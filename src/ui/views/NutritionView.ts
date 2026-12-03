import {
  addDays,
  type DateKey,
  eachDay,
  fromDateKey,
  labelShort,
  weekStart,
  WEEKDAY_SHORT,
} from '../../core/dates';
import { formatLiters, formatNumber, parseNumber } from '../../core/format';
import { html, type SafeHtml } from '../../core/html';
import { average, clamp } from '../../core/math';
import {
  dayTotal,
  dishPerPortion,
  entryNutrients,
  isFruitVeg,
  type DayLog,
  type DiaryEntry,
  isLogged,
  MEAL_IDS,
  type MealId,
  type Nutrients,
  portionCount,
  unitOf,
  waterOf,
} from '../../domain/nutrition';
import { matchesSearch, sortedByName } from '../../domain/foodLibrary';
import { bucketize, resolveRange } from '../../domain/ranges';
import { isSuppTaken, SUPP_TIMES, type SuppTime, toggleSupp } from '../../domain/supplements';
import { normalizeMealList } from '../../storage/schema';
import { brandPrefix, emptyState, fruitVegDot, rangePicker, statsGrid, type Stat } from '../components';
import { ICONS } from '../icons';
import { MEAL_LABELS, SUPP_LABELS } from '../labels';
import { AmountSheet } from '../sheets/AmountSheet';
import { DishSheet } from '../sheets/DishSheet';
import { FoodSheet } from '../sheets/FoodSheet';
import { PickSheet } from '../sheets/PickSheet';
import { loadSampleLibrary, setWater } from '../shared';
import { entryAmountText, macroLine } from '../text';
import type { ActionData, AppContext, NutritionMetric, NutritionTab, View } from '../types';

const TABS: ReadonlyArray<[NutritionTab, string]> = [
  ['diary', 'Tagebuch'],
  ['trend', 'Verlauf'],
  ['foods', 'Lebensmittel'],
  ['dishes', 'Gerichte'],
];

const METRICS: ReadonlyArray<[NutritionMetric, string]> = [
  ['k', 'Kalorien'],
  ['mac', 'Makros'],
  ['w', 'Wasser'],
  ['o', 'Obst & Gemüse'],
  ['b', 'Ballaststoffe'],
  ['s', 'Zucker'],
  ['sf', 'Ges. Fettsäuren'],
];

/** Metrics with an upper limit instead of a target to reach. */
const LIMIT_METRICS: ReadonlySet<NutritionMetric> = new Set<NutritionMetric>(['k', 's', 'sf']);

/** Nutrition: diary for a day, trend charts, food library and dishes. */
export class NutritionView implements View {
  constructor(private readonly ctx: AppContext) {}

  render(): SafeHtml {
    const tab = this.ctx.state.nutritionTab;
    const button =
      tab === 'foods'
        ? html`<button class="pill" data-act="newfood">${ICONS.plus}<span>Neu</span></button>`
        : tab === 'dishes'
          ? html`<button class="pill" data-act="newdish">${ICONS.plus}<span>Neu</span></button>`
          : '';
    const body =
      tab === 'diary'
        ? this.renderDiary()
        : tab === 'trend'
          ? this.renderTrend()
          : tab === 'foods'
            ? this.renderFoods()
            : this.renderDishes();
    return html`<header class="top"><h1>Ernährung</h1>${button}</header><div class="subnav">${TABS.map(
      ([key, label]) =>
        html`<button class="${tab === key ? 'on' : ''}" data-act="ntab" data-v="${key}">${label}</button>`,
    )}</div>${body}`;
  }

  // ---------- Diary ----------

  private renderDiary(): SafeHtml {
    const { ctx } = this;
    const { data } = ctx.store;
    const today = ctx.today();
    const day = ctx.state.day;
    const total = dayTotal(data.days[day]);
    const kcalGoal = ctx.goal('k');
    const entries = data.days[day]?.entries ?? [];
    const libraryEmpty = !Object.keys(data.foods).length && !Object.keys(data.dishes).length;
    const showWeekday = day === today || day === addDays(today, -1);
    return html`<div class="dayhead"><div><b>${this.dayTitle(day, today)}</b> <span>${fromDateKey(day).toLocaleDateString('de-DE', { weekday: showWeekday ? 'long' : undefined, day: 'numeric', month: 'long' })}</span></div>${day !== today ? html`<button class="pill lite" data-act="today">Zu heute</button>` : ''}</div>
      ${this.weekStrip(day, today, kcalGoal)}
      ${this.waterBand(data.days[day])}
      ${this.calorieBand(total.k, kcalGoal)}
      <section class="figs"><div class="macros">${this.figure('Kohlenhydrate', 'KH', 'c', total.c, ctx.goal('c'))}${this.figure('Protein', 'Protein', 'p', total.p, ctx.goal('p'))}${this.figure('Fett', 'Fett', 'f', total.f, ctx.goal('f'))}</div>
      <div class="macros one">${this.figure('Obst & Gemüse', 'Obst & Gemüse', 'veg', total.o, ctx.goal('o'))}</div>
      <div class="macros">${this.figure('Zucker', 'Zucker', 'ink', total.s, ctx.goal('s'), true)}${this.figure('Ballaststoffe', 'Ballastst.', 'fib', total.b, ctx.goal('b'))}${this.figure('Ges. Fettsäuren', 'Ges. Fett', 'ink', total.sf, ctx.goal('sf'), true)}</div>
      ${this.suppsSection(data.days[day])}</section>
      ${libraryEmpty && !entries.length ? html`<div class="empty"><h3>Leg los mit deinen Lebensmitteln</h3><p>Trag ein, was du isst, mit den Nährwerten pro 100 g von der Verpackung. Daraus kannst du auch Gerichte bauen.</p><div class="acts"><button class="btn pri" data-act="newfood">Lebensmittel anlegen</button><button class="btn" data-act="seed">Beispiele laden</button></div></div>` : ''}
      ${MEAL_IDS.map((meal) => this.mealSection(meal, entries))}`;
  }

  private dayTitle(day: DateKey, today: DateKey): string {
    if (day === today) return 'Heute';
    if (day === addDays(today, -1)) return 'Gestern';
    if (day === addDays(today, 1)) return 'Morgen';
    return fromDateKey(day).toLocaleDateString('de-DE', { weekday: 'long' });
  }

  private weekStrip(day: DateKey, today: DateKey, kcalGoal: number): SafeHtml {
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));
    return html`<div class="weekrow"><button class="arr" data-act="week" data-v="-7" aria-label="Vorherige Woche">${ICONS.back}</button><div class="week">${days.map(
      (d) => {
        const kcal = dayTotal(this.ctx.store.data.days[d]).k;
        const date = fromDateKey(d);
        const height = clamp(kcal / kcalGoal, 0, 1) * 100;
        return html`<button class="wd${d === day ? ' on' : ''}${d === today ? ' td' : ''}" data-act="day" data-k="${d}" aria-label="${date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${formatNumber(kcal)} kcal"><span>${WEEKDAY_SHORT[date.getDay()]}</span><i><b class="${kcal > kcalGoal * 1.05 ? 'over' : ''}" style="height:${height.toFixed(1)}%"></b></i><em>${date.getDate()}</em></button>`;
      },
    )}</div><button class="arr" data-act="week" data-v="7" aria-label="Nächste Woche">${ICONS.next}</button></div>`;
  }

  private waterBand(day: DayLog | undefined): SafeHtml {
    const goal = this.ctx.goal('w');
    const water = waterOf(day);
    return html`<section class="band" aria-label="Wasser"><div class="ml"><i style="background:var(--wat)"></i>Wasser</div><div class="mv">${formatLiters(water)}<small> / ${formatLiters(goal)} l</small></div><div class="bar"><span style="width:${Math.min(100, (water / goal) * 100).toFixed(1)}%;background:var(--wat)"></span></div>
      <div class="wctl"><button class="icon" data-act="wsub" aria-label="Menge abziehen">${ICONS.minus}</button><input id="wml" inputmode="numeric" enterkeyhint="done" value="${this.ctx.state.waterAmount}" placeholder="Menge in ml" aria-label="Wassermenge in Milliliter" autocomplete="off"><button class="icon" data-act="wplus" aria-label="Menge hinzufügen">${ICONS.plus}</button></div></section>`;
  }

  /** Calories of the day against the goal, shown like the other figures. */
  private calorieBand(kcal: number, goal: number): SafeHtml {
    const rest = goal - kcal;
    const over = rest < 0;
    const width = goal > 0 ? Math.min(100, (kcal / goal) * 100) : 0;
    return html`<section class="band" aria-label="Kalorien"><div class="ml"><i style="background:var(--ink)"></i>Kalorien</div><div class="bandrow"><div class="mv${over ? ' warn' : ''}">${formatNumber(kcal)}<small> / ${formatNumber(goal)} kcal</small></div><span class="rest${over ? ' warn' : ''}">${formatNumber(Math.abs(rest))} ${over ? 'zu viel' : 'übrig'}</span></div><div class="bar"><span style="width:${width.toFixed(1)}%;background:var(--${over ? 'warn' : 'ink'})"></span></div></section>`;
  }

  private figure(
    label: string,
    shortLabel: string,
    color: string,
    value: number,
    goal: number,
    isLimit = false,
  ): SafeHtml {
    const over = isLimit && goal > 0 && value > goal;
    const width = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
    return html`<div><div class="ml"><i style="background:var(--${color})"></i><span class="long">${label}</span><span class="short">${shortLabel}</span></div><div class="mv${over ? ' warn' : ''}">${formatNumber(value)}<small> / ${formatNumber(goal)} g</small></div><div class="bar"><span style="width:${width.toFixed(1)}%;background:var(--${over ? 'warn' : color})"></span></div></div>`;
  }

  /** One meal of the diary; the list of entries can be collapsed (remembered in the preferences). */
  private mealSection(meal: MealId, entries: readonly DiaryEntry[]): SafeHtml {
    const mealEntries = entries.filter((e) => (e.m || 's') === meal);
    const kcal = mealEntries.reduce((a, e) => a + entryNutrients(e).k, 0);
    const label = MEAL_LABELS[meal];
    const expanded = !this.ctx.store.data.prefs.collapsedMeals.includes(meal);
    const listId = `meal-${meal}`;
    return html`<section class="meal"><div class="mh"><h2><button class="mt" data-act="toggleMeal" data-m="${meal}" aria-expanded="${String(expanded)}"${mealEntries.length ? html` aria-controls="${listId}"` : ''}>${ICONS.next}<span>${label}</span></button></h2>${mealEntries.length ? html`<span class="mk">${formatNumber(kcal)} kcal</span>` : ''}<button class="plus" data-act="add" data-m="${meal}" aria-label="${label}: hinzufügen">${ICONS.plus}</button></div>${
      mealEntries.length
        ? html`<ul class="list" id="${listId}"${expanded ? '' : html` hidden`}>${mealEntries.map((e) => {
            const n = entryNutrients(e);
            return html`<li><button class="row" data-act="ent" data-id="${e.id}"><span class="rn">${fruitVegDot(n.o > 0)}${e.name}</span><span class="rs">${brandPrefix(e.brand)}<span class="nw">${entryAmountText(e)}</span> · <span class="nw">${macroLine(n)}</span></span><span class="rk">${formatNumber(n.k)}<small> kcal</small></span></button></li>`;
          })}</ul>`
        : ''
    }</section>`;
  }

  /** Supplements of the day: taken in the morning and in the evening, yes or no. */
  private suppsSection(day: DayLog | undefined): SafeHtml {
    return html`<section class="supps" aria-labelledby="supps-title"><h2 id="supps-title">Supps</h2><div class="supprow">${SUPP_TIMES.map(
      (time) =>
        html`<button class="supp" data-act="supp" data-v="${time}" aria-pressed="${String(isSuppTaken(day, time))}"><span class="box">${ICONS.check}</span>${SUPP_LABELS[time]}</button>`,
    )}</div></section>`;
  }

  private toggleMeal(meal: MealId): void {
    const { prefs } = this.ctx.store.data;
    const collapsed = prefs.collapsedMeals.includes(meal)
      ? prefs.collapsedMeals.filter((m) => m !== meal)
      : normalizeMealList([...prefs.collapsedMeals, meal]);
    this.ctx.store.setPrefs({ ...prefs, collapsedMeals: collapsed });
    this.ctx.render();
  }

  // ---------- Trend ----------

  private renderTrend(): SafeHtml {
    const { ctx } = this;
    const { data } = ctx.store;
    const state = ctx.state.ranges.nut;
    const today = ctx.today();
    const dataDays = Object.keys(data.days).filter(
      (d) => isLogged(data.days[d]) || waterOf(data.days[d]) > 0,
    );
    const range = resolveRange(state, today, dataDays);
    const { unit, buckets } = bucketize(range.from, range.to);
    const days = eachDay(range.from, range.to);
    const metric = ctx.state.nutritionMetric;
    const isWater = metric === 'w';
    const has = (d: DateKey) => (isWater ? waterOf(data.days[d]) > 0 : isLogged(data.days[d]));
    const logged = days.filter(has);
    const value = (d: DateKey, key: keyof Nutrients) =>
      isWater ? waterOf(data.days[d]) / 1000 : dayTotal(data.days[d])[key];
    const bucketValue = (bucketDays: readonly DateKey[], key: keyof Nutrients) =>
      average(bucketDays.filter(has).map((d) => value(d, key)));
    const avg = (key: keyof Nutrients) => average(logged.map((d) => value(d, key)));
    const per = unit === 'day' ? '' : ' Ø/Tag';
    const metricChips = html`<div class="ranges" style="margin-top:12px">${METRICS.map(
      ([key, label]) =>
        html`<button class="${metric === key ? 'on' : ''}" data-act="nm" data-v="${key}">${label}</button>`,
    )}</div>`;

    let stats: Stat[];
    let chart: SafeHtml;
    if (metric === 'mac') {
      const protein = buckets.map((b) => bucketValue(b.days, 'p') * 4);
      const carbs = buckets.map((b) => bucketValue(b.days, 'c') * 4);
      const fat = buckets.map((b) => bucketValue(b.days, 'f') * 9);
      stats = [
        {
          label: 'Ø Protein',
          value: `${formatNumber(avg('p'))} g`,
          note: `Ziel ${formatNumber(ctx.goal('p'))} g`,
        },
        {
          label: 'Ø Kohlenhydrate',
          value: `${formatNumber(avg('c'))} g`,
          note: `Ziel ${formatNumber(ctx.goal('c'))} g`,
        },
        {
          label: 'Ø Fett',
          value: `${formatNumber(avg('f'))} g`,
          note: `Ziel ${formatNumber(ctx.goal('f'))} g`,
        },
        { label: 'Erfasste Tage', value: `${logged.length} / ${days.length}` },
      ];
      chart = ctx.charts.embed('nutrition', {
        kind: 'bars',
        title: 'Makros',
        labels: buckets.map((b) => b.label),
        stacks: [
          { color: 'var(--p)', values: protein },
          { color: 'var(--c)', values: carbs },
          { color: 'var(--f)', values: fat },
        ],
        goal: ctx.goal('k'),
        legend: [
          ['var(--p)', 'Protein'],
          ['var(--c)', 'Kohlenhydrate'],
          ['var(--f)', 'Fett'],
        ],
        readout: (i) =>
          i === null
            ? html`Energie aus Makros${per} · tippe auf einen Balken`
            : html`<b>${buckets[i]!.longLabel}</b> · P ${formatNumber(protein[i]! / 4)} g · K ${formatNumber(carbs[i]! / 4)} g · F ${formatNumber(fat[i]! / 9)} g`,
      });
    } else {
      const key: keyof Nutrients = metric === 'w' ? 'k' : metric;
      const meta: Record<
        Exclude<NutritionMetric, 'mac'>,
        [unit: string, goal: number, color: string, decimals: number]
      > = {
        k: ['kcal', ctx.goal('k'), 'var(--ink)', 0],
        w: ['l', ctx.goal('w') / 1000, 'var(--wat)', 2],
        o: ['g', ctx.goal('o'), 'var(--veg)', 0],
        b: ['g', ctx.goal('b'), 'var(--fib)', 0],
        s: ['g', ctx.goal('s'), 'var(--ink)', 0],
        sf: ['g', ctx.goal('sf'), 'var(--ink)', 0],
      };
      const [u, goal, color, decimals] = meta[metric];
      const title = METRICS.find(([k]) => k === metric)![1];
      const values = buckets.map((b) => bucketValue(b.days, key));
      const isLimit = LIMIT_METRICS.has(metric);
      const hits = logged.filter((d) => (isLimit ? value(d, key) <= goal : value(d, key) >= goal)).length;
      const best = logged.reduce<DateKey | null>(
        (a, d) => (a === null || value(d, key) > value(a, key) ? d : a),
        null,
      );
      stats = [
        { label: 'Ø pro Tag', value: `${formatNumber(avg(key), decimals)} ${u}`, note: 'an erfassten Tagen' },
        {
          label: isLimit ? 'Im Rahmen' : 'Ziel erreicht',
          value: `${hits} / ${logged.length} Tage`,
          note: `${isLimit ? 'höchstens' : 'mind.'} ${formatNumber(goal, decimals)} ${u}`,
        },
        {
          label: 'Höchster Tag',
          value: best ? `${formatNumber(value(best, key), decimals)} ${u}` : '–',
          note: best ? labelShort(best) : '',
        },
        { label: 'Erfasste Tage', value: `${logged.length} / ${days.length}` },
      ];
      chart = ctx.charts.embed('nutrition', {
        kind: 'bars',
        title,
        labels: buckets.map((b) => b.label),
        stacks: [{ color, values }],
        goal,
        goalLabel: metric === 'k' || !isLimit ? 'Ziel' : 'max.',
        formatY: (v) => formatNumber(v, decimals),
        readout: (i) =>
          i === null
            ? html`${title} pro Tag${unit === 'day' ? '' : ` (Ø je ${unit === 'week' ? 'Woche' : 'Monat'})`} · tippe auf einen Balken`
            : html`<b>${buckets[i]!.longLabel}</b> · ${values[i]! > 0 ? `${formatNumber(values[i]!, decimals)} ${u}${per}` : 'nichts erfasst'}`,
      });
    }
    return html`${rangePicker('nut', state, range, today)}${metricChips}${statsGrid(stats)}${logged.length ? chart : emptyState('In diesem Zeitraum ist noch nichts erfasst.')}`;
  }

  // ---------- Library ----------

  private renderFoods(): SafeHtml {
    const foods = this.ctx.store.data.foods;
    const query = this.ctx.state.foodQuery;
    return html`${Object.keys(foods).length ? html`<input id="qf" class="search" type="search" placeholder="Lebensmittel oder Marke suchen" value="${query}" autocomplete="off">` : ''}<div id="fl">${this.foodList()}</div>`;
  }

  foodList(): SafeHtml {
    const all = sortedByName(this.ctx.store.data.foods);
    if (!all.length)
      return html`<div class="empty"><h3>Noch keine Lebensmittel</h3><p>Lege an, was du regelmäßig isst. Die Nährwerte stehen auf der Verpackung, in derselben Reihenfolge wie hier.</p><div class="acts"><button class="btn pri" data-act="newfood">Lebensmittel anlegen</button><button class="btn" data-act="seed">Beispiele laden</button></div></div>`;
    const query = this.ctx.state.foodQuery;
    const list = all.filter(([, f]) => matchesSearch(f, query));
    if (!list.length) return html`<p class="hint">Nichts gefunden für „${query}“.</p>`;
    return html`<ul class="list">${list.map(([id, f]) => {
      const u = unitOf(f);
      return html`<li><button class="row" data-act="editfood" data-id="${id}"><span class="rn">${fruitVegDot(isFruitVeg(f))}${f.name}</span><span class="rs">${brandPrefix(f.brand)}<span class="nw">pro 100 ${u}</span> · <span class="nw">${macroLine(f)}</span>${f.s || f.b ? html` · <span class="nw">Zucker ${formatNumber(f.s, 1)} · Ballastst. ${formatNumber(f.b, 1)}</span>` : ''}${f.pl && f.pg > 0 ? html` · <span class="nw">1 ${f.pl} = ${formatNumber(f.pg)} ${u}</span>` : ''}</span><span class="rk">${formatNumber(f.k)}<small> kcal</small></span></button></li>`;
    })}</ul><p class="count">${all.length} Lebensmittel · <i class="ogd"></i>zählt zu Obst &amp; Gemüse</p>`;
  }

  private renderDishes(): SafeHtml {
    const dishes = this.ctx.store.data.dishes;
    const query = this.ctx.state.dishQuery;
    return html`${Object.keys(dishes).length ? html`<input id="qd" class="search" type="search" placeholder="Gerichte suchen" value="${query}" autocomplete="off">` : ''}<div id="dl">${this.dishList()}</div>`;
  }

  dishList(): SafeHtml {
    const { foods, dishes } = this.ctx.store.data;
    const all = sortedByName(dishes);
    if (!all.length)
      return html`<div class="empty"><h3>Noch keine Gerichte</h3><p>Ein Gericht fasst mehrere Lebensmittel zusammen, zum Beispiel dein Frühstück oder ein Rezept für mehrere Portionen.</p><div class="acts"><button class="btn pri" data-act="newdish">Gericht anlegen</button></div></div>`;
    const query = this.ctx.state.dishQuery;
    const list = all.filter(([, d]) => matchesSearch(d, query));
    if (!list.length) return html`<p class="hint">Nichts gefunden für „${query}“.</p>`;
    return html`<ul class="list">${list.map(([id, d]) => {
      const per = dishPerPortion(d, foods);
      const n = portionCount(d);
      const items = d.items.length;
      return html`<li><button class="row" data-act="editdish" data-id="${id}"><span class="rn">${fruitVegDot(per.o > 0)}${d.name}</span><span class="rs"><span class="nw">${n === 1 ? '1 Portion' : `${formatNumber(n)} Portionen`} · ${items} ${items === 1 ? 'Zutat' : 'Zutaten'}</span> · <span class="nw">${macroLine(per)}</span>${per.o > 0 ? html` · <span class="nw">${formatNumber(per.o)} g Obst &amp; Gemüse</span>` : ''}</span><span class="rk">${formatNumber(per.k)}<small> kcal</small></span></button></li>`;
    })}</ul><p class="count">Werte pro Portion</p>`;
  }

  // ---------- Events ----------

  handleAction(action: string, data: ActionData): boolean {
    const { ctx } = this;
    switch (action) {
      case 'ntab':
        ctx.state.nutritionTab = data.v as NutritionTab;
        break;
      case 'day':
        ctx.state.day = data.k!;
        break;
      case 'week':
        ctx.state.day = addDays(ctx.state.day, Number(data.v));
        break;
      case 'today':
        ctx.state.day = ctx.today();
        break;
      case 'nm':
        ctx.state.nutritionMetric = data.v as NutritionMetric;
        break;
      case 'wplus':
        this.changeWater(1);
        return true;
      case 'wsub':
        this.changeWater(-1);
        return true;
      case 'add':
        ctx.sheets.open(new PickSheet(ctx, data.m as MealId));
        return true;
      case 'toggleMeal':
        this.toggleMeal(data.m as MealId);
        return true;
      case 'supp': {
        const day = ctx.state.day;
        ctx.store.put('days', day, toggleSupp(ctx.store.data.days[day], day, data.v as SuppTime));
        ctx.render();
        return true;
      }
      case 'ent': {
        const entry = ctx.store.data.days[ctx.state.day]?.entries.find((e) => e.id === data.id);
        if (entry) ctx.sheets.open(AmountSheet.forEntry(ctx, entry));
        return true;
      }
      case 'newfood':
        ctx.sheets.open(new FoodSheet(ctx, null), 'fe-name');
        return true;
      case 'editfood':
        ctx.sheets.open(new FoodSheet(ctx, data.id ?? null));
        return true;
      case 'newdish':
        ctx.sheets.open(new DishSheet(ctx, null), 'de-name');
        return true;
      case 'editdish':
        ctx.sheets.open(new DishSheet(ctx, data.id ?? null));
        return true;
      case 'seed':
        loadSampleLibrary(ctx);
        return true;
      default:
        return false;
    }
    ctx.render();
    return true;
  }

  handleInput(element: HTMLInputElement | HTMLTextAreaElement): boolean {
    if (element.id === 'wml') {
      this.ctx.state.waterAmount = element.value;
      return true;
    }
    if (element.id === 'qf') {
      this.ctx.state.foodQuery = element.value;
      document.getElementById('fl')!.innerHTML = this.foodList().value;
      return true;
    }
    if (element.id === 'qd') {
      this.ctx.state.dishQuery = element.value;
      document.getElementById('dl')!.innerHTML = this.dishList().value;
      return true;
    }
    return false;
  }

  handleEnter(element: HTMLInputElement): boolean {
    if (element.id !== 'wml') return false;
    this.changeWater(1);
    return true;
  }

  private changeWater(direction: 1 | -1): void {
    const { ctx } = this;
    const input = document.getElementById('wml') as HTMLInputElement | null;
    const amount = Math.round(parseNumber(input?.value));
    if (!(amount > 0)) {
      ctx.toast('Bitte zuerst eine Menge in ml eintippen');
      input?.focus();
      return;
    }
    const day = ctx.state.day;
    const before = waterOf(ctx.store.data.days[day]);
    if (direction < 0 && before <= 0) {
      ctx.toast('Es ist noch kein Wasser eingetragen');
      return;
    }
    setWater(ctx, day, before + direction * amount);
    ctx.render();
    ctx.toast(
      `${direction > 0 ? '+' : '−'} ${formatNumber(direction > 0 ? amount : Math.min(amount, before))} ml Wasser`,
      () => {
        setWater(ctx, day, before);
        ctx.render();
      },
    );
  }
}

/**
 * Nutrition domain: the data model of foods, dishes and diary entries, and nutrient arithmetic.
 * Entering, searching and sorting foods lives in ./foodLibrary.
 *
 * Stored field names are short for compact storage and backwards compatibility
 * with existing backups; their meaning is documented on each type.
 */
import type { DateKey } from '../core/dates';
import { parseNumber } from '../core/format';
import type { SuppTime } from './supplements';

/** Nutrient amounts. Units: kcal for energy, grams otherwise. */
export interface Nutrients {
  /** Energy (kcal) */
  k: number;
  /** Fat (g) */
  f: number;
  /** Saturated fatty acids, part of fat (g) */
  sf: number;
  /** Carbohydrates (g) */
  c: number;
  /** Sugar, part of carbohydrates (g) */
  s: number;
  /** Fibre (g) */
  b: number;
  /** Protein (g) */
  p: number;
  /** Amount that counts as fruit & vegetables (g) */
  o: number;
}

/** All nutrient keys, in the order of the nutrition table on food packaging. */
export const NUTRIENT_KEYS = [
  'k',
  'f',
  'sf',
  'c',
  's',
  'b',
  'p',
  'o',
] as const satisfies readonly (keyof Nutrients)[];

/** Nutrients a food states per 100 g/ml (fruit & vegetables come from the food's flag instead). */
export type FoodNutrients = Omit<Nutrients, 'o'>;
export type FoodNutrientKey = keyof FoodNutrients;
export const FOOD_NUTRIENT_KEYS: readonly FoodNutrientKey[] = NUTRIENT_KEYS.filter(
  (key): key is FoodNutrientKey => key !== 'o',
);

export const ZERO_NUTRIENTS: Readonly<Nutrients> = Object.freeze({
  k: 0,
  f: 0,
  sf: 0,
  c: 0,
  s: 0,
  b: 0,
  p: 0,
  o: 0,
});

export type Unit = 'g' | 'ml';

/**
 * How the user recognises a food: its name and, optionally, the brand or manufacturer.
 * Two foods may share a name if their brands differ ("Skyr natur" by two dairies).
 * `brand` is omitted when there is none.
 */
export interface FoodIdentity {
  name: string;
  brand?: string;
}

/** A food from the user's library. Nutrient values are per 100 g (or 100 ml). */
export interface Food extends FoodIdentity, FoodNutrients {
  /** Reference unit: values are per 100 of this unit */
  u: Unit;
  /** Counts as fruit & vegetables */
  og: boolean;
  /** Optional portion name, e.g. "Stück" */
  pl: string;
  /** Portion size in the reference unit (0 = no portion) */
  pg: number;
  /** Last change (ms since epoch) */
  ts: number;
}

/**
 * One ingredient of a dish, with a snapshot of the food's name, brand and nutrients per gram
 * (used if the food is deleted).
 */
export interface DishItem extends FoodIdentity {
  id: string;
  /** Amount in the food's unit */
  g: number;
  u: Unit;
  per: Nutrients;
}

/** A dish (recipe) made of several foods. */
export interface Dish {
  name: string;
  /** Number of portions the recipe yields */
  n: number;
  items: DishItem[];
  ts: number;
}

export type MealId = 'b' | 'l' | 'd' | 's';
export const MEAL_IDS: readonly MealId[] = ['b', 'l', 'd', 's'];

/**
 * One diary entry. Name, brand and `per` (nutrients per unit of `q`) are snapshots taken when
 * logging, so the history stays stable when a food is edited or deleted later.
 */
export interface DiaryEntry extends FoodIdentity {
  id: string;
  /** 'f' = food, 'd' = dish */
  t: 'f' | 'd';
  /** Id of the food or dish */
  ref: string;
  /** Quantity: grams/ml for foods, portions for dishes */
  q: number;
  /** Unit of q: 'g', 'ml' or 'P' (portions) */
  u: string;
  per: Nutrients;
  m: MealId;
  /** Portion name and size of the food at the time of logging (optional) */
  pl?: string;
  pg?: number;
}

/** Everything logged on one day. `w` = water in ml. */
export interface DayLog {
  date: DateKey;
  entries: DiaryEntry[];
  /** Water (ml) */
  w?: number;
  /** Supplements taken (see ./supplements) */
  supps?: SuppTime[];
}

export type FoodLibrary = Readonly<Record<string, Food>>;
export type DishLibrary = Readonly<Record<string, Dish>>;

export const MAX_NAME_LENGTH = 120;
export const MAX_BRAND_LENGTH = 80;

/** Trims and shortens a brand; returns undefined if there is none. */
export function normalizeBrand(brand: unknown): string | undefined {
  const text = String(brand ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_BRAND_LENGTH)
    .trim();
  return text || undefined;
}

/** Name and brand of a food, as snapshot for diary entries and dish ingredients. */
export function identityOf(food: FoodIdentity): FoodIdentity {
  const brand = normalizeBrand(food.brand);
  return brand ? { name: food.name, brand } : { name: food.name };
}

/** A dish ingredient: `amount` of `food`, with a snapshot of its identity and values. */
export function ingredientOf(id: string, food: Food, amount: number): DishItem {
  return { id, ...identityOf(food), g: amount, u: unitOf(food), per: perGram(food) };
}

export function addNutrients(a: Nutrients, b: Partial<Nutrients> | undefined, factor = 1): Nutrients {
  const result = { ...ZERO_NUTRIENTS };
  for (const key of NUTRIENT_KEYS) result[key] = (Number(a[key]) || 0) + (Number(b?.[key]) || 0) * factor;
  return result;
}

export function scaleNutrients(n: Partial<Nutrients> | undefined, factor: number): Nutrients {
  return addNutrients(ZERO_NUTRIENTS, n ?? ZERO_NUTRIENTS, factor);
}

export function unitOf(item: { u?: string }): Unit {
  return item.u === 'ml' ? 'ml' : 'g';
}

/** Nutrients per gram (or ml) of a food. Fruit & vegetables count 1:1 if the food is flagged. */
export function perGram(food: FoodNutrients & Pick<Food, 'og'>): Nutrients {
  const result: Nutrients = { ...ZERO_NUTRIENTS, o: food.og ? 1 : 0 };
  for (const key of FOOD_NUTRIENT_KEYS) result[key] = parseNumber(food[key]) / 100;
  return result;
}

/** Total nutrients of a whole dish, using current food values where the food still exists. */
export function dishTotal(dish: Pick<Dish, 'items'>, foods: FoodLibrary): Nutrients {
  return (dish.items ?? []).reduce((total, item) => {
    const food = foods[item.id];
    return addNutrients(total, food ? perGram(food) : item.per, parseNumber(item.g));
  }, ZERO_NUTRIENTS as Nutrients);
}

export function portionCount(dish: Pick<Dish, 'n'>): number {
  return Math.max(1, parseNumber(dish.n) || 1);
}

export function dishPerPortion(dish: Pick<Dish, 'items' | 'n'>, foods: FoodLibrary): Nutrients {
  return scaleNutrients(dishTotal(dish, foods), 1 / portionCount(dish));
}

export function entryNutrients(entry: Pick<DiaryEntry, 'per' | 'q'>): Nutrients {
  return scaleNutrients(entry.per, parseNumber(entry.q));
}

export function dayTotal(day: DayLog | undefined): Nutrients {
  return (day?.entries ?? []).reduce(
    (t, e) => addNutrients(t, e.per, parseNumber(e.q)),
    ZERO_NUTRIENTS as Nutrients,
  );
}

export function isLogged(day: DayLog | undefined): boolean {
  return (day?.entries ?? []).length > 0;
}

/** The day log with the water amount set (ml, at least 0); everything else of the day stays. */
export function withWater(day: DayLog | undefined, date: DateKey, ml: number): DayLog {
  return { ...day, date, entries: day?.entries ?? [], w: Math.max(0, Math.round(ml)) };
}

export function waterOf(day: DayLog | undefined): number {
  return parseNumber(day?.w);
}

/** What a diary entry stores about its food or dish (everything except amount and meal). */
export interface EntrySnapshot extends FoodIdentity {
  per: Nutrients;
  u: string;
  pl?: string;
  pg?: number;
}

/**
 * The snapshot an entry would get if it were logged now, from the current values of its food or
 * dish. Null if the food or dish no longer exists.
 */
export function currentSnapshot(
  entry: Pick<DiaryEntry, 't' | 'ref'>,
  foods: FoodLibrary,
  dishes: DishLibrary,
): EntrySnapshot | null {
  if (entry.t === 'd') {
    const dish = dishes[entry.ref];
    return dish ? { name: dish.name, per: dishPerPortion(dish, foods), u: 'P' } : null;
  }
  const food = foods[entry.ref];
  if (!food) return null;
  const portion = food.pl && food.pg > 0 ? { pl: food.pl, pg: food.pg } : {};
  return { ...identityOf(food), per: perGram(food), u: unitOf(food), ...portion };
}

/** True if a stored snapshot differs from the current one (values, name, brand, unit or portion). */
export function isSnapshotOutdated(stored: EntrySnapshot, current: EntrySnapshot): boolean {
  const differs = (a: number, b: number) => Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  return (
    stored.name !== current.name ||
    (stored.brand ?? '') !== (current.brand ?? '') ||
    stored.u !== current.u ||
    (stored.pl ?? '') !== (current.pl ?? '') ||
    (stored.pg ?? 0) !== (current.pg ?? 0) ||
    NUTRIENT_KEYS.some((key) => differs(parseNumber(stored.per[key]), current.per[key]))
  );
}

/** Energy implied by the macronutrients (EU factors: protein/carbs 4, fat 9, fibre 2 kcal/g). */
export function energyFromNutrients(
  n: Pick<Nutrients, 'p' | 'c' | 'f'> & Partial<Pick<Nutrients, 'b'>>,
): number {
  return n.p * 4 + n.c * 4 + n.f * 9 + (n.b ?? 0) * 2;
}

/** Suggested meal for the current hour. */
export function mealForHour(hour: number): MealId {
  if (hour < 10) return 'b';
  if (hour < 14) return 'l';
  if (hour >= 17 && hour < 21) return 'd';
  return 's';
}

/** True if `q` portions of size `pg` is a "nice" number (multiple of ¼). */
export function isWholePortion(q: number, pg: number): boolean {
  if (!(pg > 0)) return false;
  const n = q / pg;
  return Math.abs(n * 4 - Math.round(n * 4)) < 0.01;
}

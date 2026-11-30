/** Helpers shared by several views and sheets. */
import type { DateKey } from '../core/dates';
import { newId } from '../core/ids';
import { buildSampleLibrary } from '../domain/sampleData';
import type { AppContext } from './types';

/** Sets the water amount (ml) of a day, keeping its diary entries. */
export function setWater(ctx: AppContext, day: DateKey, ml: number): void {
  const existing = ctx.store.data.days[day];
  ctx.store.put('days', day, { date: day, entries: existing?.entries ?? [], w: Math.max(0, Math.round(ml)) });
}

/** Adds the sample foods and dishes to the library. */
export function loadSampleLibrary(ctx: AppContext): void {
  const { foods, dishes } = buildSampleLibrary(newId);
  ctx.store.batch((data) => {
    Object.assign(data.foods, foods);
    Object.assign(data.dishes, dishes);
  });
  ctx.render();
  if (ctx.sheets.isOpen) ctx.sheets.redraw();
  ctx.toast('Beispiele geladen. Typische Werte, bitte mit deinen Verpackungen abgleichen');
}

/** Helpers shared by several views and sheets. */
import type { DateKey } from '../core/dates';
import { newId } from '../core/ids';
import { withWater } from '../domain/nutrition';
import { buildSampleLibrary } from '../domain/sampleData';
import type { AppContext } from './types';

/** Sets the water amount (ml) of a day. */
export function setWater(ctx: AppContext, day: DateKey, ml: number): void {
  ctx.store.put('days', day, withWater(ctx.store.data.days[day], day, ml));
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

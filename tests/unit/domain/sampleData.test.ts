import { describe, expect, it } from 'vitest';
import { checkFoodValues } from '../../../src/domain/foodLibrary';
import { dishPerPortion } from '../../../src/domain/nutrition';
import { buildSampleLibrary, SAMPLE_FOODS } from '../../../src/domain/sampleData';

describe('sample library', () => {
  it('has plausible food values (parts within their whole, energy matching the macros)', () => {
    for (const [name, , k, f, sf, c, s, b, p] of SAMPLE_FOODS) {
      expect(checkFoodValues({ k, f, sf, c, s, b, p }), name).toEqual({ kind: 'ok' });
    }
  });

  it('builds generic foods (without brand) and dishes that reference them', () => {
    let i = 0;
    const { foods, dishes } = buildSampleLibrary((prefix) => `${prefix}${i++}`, 0);
    expect(Object.keys(foods)).toHaveLength(SAMPLE_FOODS.length);
    for (const food of Object.values(foods)) expect(food).not.toHaveProperty('brand');
    expect(Object.keys(dishes)).toHaveLength(2);
    for (const dish of Object.values(dishes)) {
      for (const item of dish.items) expect(foods[item.id]?.name, item.name).toBe(item.name);
      expect(dishPerPortion(dish, foods).k).toBeGreaterThan(200);
    }
  });
});

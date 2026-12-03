/** Optional starter library with typical values of generic (unbranded) foods; users should compare with their packaging. */
import { type Dish, type Food, ingredientOf, type Unit } from './nutrition';

type SampleFood = [
  name: string,
  unit: Unit,
  kcal: number,
  fat: number,
  saturatedFat: number,
  carbs: number,
  sugar: number,
  fibre: number,
  protein: number,
  /** g per 100 g/ml that count as fruit & vegetables */
  fruitVeg: number,
  portionName: string,
  portionSize: number,
];

export const SAMPLE_FOODS: readonly SampleFood[] = [
  ['Haferflocken', 'g', 372, 7, 1.3, 58.7, 0.7, 10, 13.5, 0, '', 0],
  ['Vollmilch 3,5 %', 'ml', 64, 3.5, 2.2, 4.8, 4.8, 0, 3.3, 0, 'Glas', 200],
  ['Banane', 'g', 93, 0.2, 0.1, 20, 17, 1.7, 1.2, 100, 'Stück', 120],
  ['Apfel', 'g', 54, 0.4, 0.1, 11.4, 10.3, 2, 0.3, 100, 'Stück', 150],
  ['Tomate', 'g', 18, 0.2, 0, 2.6, 2.6, 1.3, 0.9, 100, 'Stück', 80],
  ['Brokkoli', 'g', 32, 0.4, 0.1, 2.7, 1.7, 3, 2.8, 100, '', 0],
  ['Ei (Größe M)', 'g', 137, 9.3, 2.8, 0.7, 0.7, 0, 12.9, 0, 'Stück', 60],
  ['Hähnchenbrustfilet, roh', 'g', 105, 1.2, 0.3, 0, 0, 0, 23.5, 0, '', 0],
  ['Basmatireis, ungekocht', 'g', 349, 0.7, 0.2, 77.1, 0.2, 1.3, 7.9, 0, '', 0],
  ['Olivenöl', 'ml', 828, 92, 13, 0, 0, 0, 0, 0, 'EL', 10],
  ['Magerquark', 'g', 67, 0.3, 0.2, 4, 4, 0, 12, 0, 'Becher', 250],
  ['Vollkornbrot', 'g', 205, 1.5, 0.3, 36, 2, 8, 7, 0, 'Scheibe', 50],
  ['Erdnussbutter', 'g', 600, 49, 10, 12, 5, 6, 25, 0, 'EL', 15],
];

const SAMPLE_DISHES: ReadonlyArray<{
  name: string;
  portions: number;
  items: ReadonlyArray<[string, number]>;
}> = [
  {
    name: 'Hähnchen-Reis-Bowl',
    portions: 2,
    items: [
      ['Hähnchenbrustfilet, roh', 300],
      ['Basmatireis, ungekocht', 150],
      ['Brokkoli', 300],
      ['Tomate', 160],
      ['Olivenöl', 15],
    ],
  },
  {
    name: 'Overnight Oats',
    portions: 1,
    items: [
      ['Haferflocken', 60],
      ['Vollmilch 3,5 %', 150],
      ['Banane', 60],
      ['Erdnussbutter', 15],
    ],
  },
];

export function buildSampleLibrary(
  newId: (prefix: string) => string,
  now = Date.now(),
): {
  foods: Record<string, Food>;
  dishes: Record<string, Dish>;
} {
  const foods: Record<string, Food> = {};
  const idByName = new Map<string, string>();
  for (const [name, u, k, f, sf, c, s, b, p, o, pl, pg] of SAMPLE_FOODS) {
    const id = newId('f');
    idByName.set(name, id);
    foods[id] = { name, u, k, f, sf, c, s, b, p, o, pl, pg, ts: now };
  }
  const dishes: Record<string, Dish> = {};
  for (const dish of SAMPLE_DISHES) {
    dishes[newId('d')] = {
      name: dish.name,
      n: dish.portions,
      ts: now,
      items: dish.items.map(([foodName, grams]) => {
        const id = idByName.get(foodName)!;
        return ingredientOf(id, foods[id]!, grams);
      }),
    };
  }
  return { foods, dishes };
}

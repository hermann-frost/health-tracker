/**
 * The user's food library: turning form input into foods, plausibility checks,
 * search, sorting, duplicate detection and brand suggestions.
 */
import { parseNumber, toInputValue } from '../core/format';
import {
  energyFromNutrients,
  type Food,
  type FoodIdentity,
  type FoodLibrary,
  identityOf,
  isFruitVeg,
  MAX_FRUIT_VEG,
  MAX_NAME_LENGTH,
  normalizeBrand,
  NUTRIENT_KEYS,
  type NutrientKey,
  type Nutrients,
  type Unit,
  unitOf,
} from './nutrition';

// ---------- Identity: name and brand ----------

/** One-line label for messages, e.g. "Skyr natur (Arla)". */
export function foodLabel(food: FoodIdentity): string {
  const brand = normalizeBrand(food.brand);
  return brand ? `${food.name} (${brand})` : food.name;
}

/** Lower case, without accents, "ß" as "ss", single spaces: for comparing and searching. */
function fold(text: string | undefined): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * True if every word of the query occurs in the name or the brand,
 * ignoring case and accents ("skyr arla" finds "Skyr natur" by "Arla", "muller" finds "Müller").
 * An empty query matches everything.
 */
export function matchesSearch(item: FoodIdentity, query: string): boolean {
  const haystack = `${fold(item.name)} ${fold(item.brand)}`;
  return fold(query)
    .split(' ')
    .every((word) => haystack.includes(word));
}

/** Alphabetical by name, then by brand (foods without brand first). */
export function compareByName(a: FoodIdentity, b: FoodIdentity): number {
  return (
    a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }) ||
    (a.brand ?? '').localeCompare(b.brand ?? '', 'de', { sensitivity: 'base' })
  );
}

/** Records (foods or dishes) as [id, record] pairs, sorted by name and brand. */
export function sortedByName<T extends FoodIdentity>(
  records: Readonly<Record<string, T>>,
): Array<[string, T]> {
  return Object.entries(records).sort(([, a], [, b]) => compareByName(a, b));
}

/** True if both have the same name and brand, ignoring case, accents and extra spaces. */
export function isSameFood(a: FoodIdentity, b: FoodIdentity): boolean {
  return fold(a.name) === fold(b.name) && fold(a.brand) === fold(b.brand);
}

/** Id of another food with the same name and brand, or null. */
export function findDuplicate(
  foods: FoodLibrary,
  candidate: FoodIdentity,
  exceptId?: string | null,
): string | null {
  const match = Object.entries(foods).find(([id, food]) => id !== exceptId && isSameFood(food, candidate));
  return match ? match[0] : null;
}

/** Brands used in the library, alphabetical, one spelling per brand (for input suggestions). */
export function knownBrands(foods: FoodLibrary): string[] {
  const byKey = new Map<string, string>();
  for (const food of Object.values(foods)) {
    const brand = normalizeBrand(food.brand);
    if (brand && !byKey.has(fold(brand))) byKey.set(fold(brand), brand);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
}

// ---------- Form input ----------

/**
 * Raw values of the food form, as typed (decimal comma allowed, empty = 0). `og` is the switch
 * "counts as fruit & vegetables"; `o` how much of 100 g/ml counts (empty = all of it).
 */
export interface FoodInput extends Record<NutrientKey | 'pg', string> {
  name: string;
  brand: string;
  u: Unit;
  og: boolean;
  /** Portion name, e.g. "Stück" */
  pl: string;
}

export const EMPTY_FOOD_INPUT: Readonly<FoodInput> = Object.freeze({
  name: '',
  brand: '',
  u: 'g',
  og: false,
  pl: '',
  pg: '',
  ...(Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, ''])) as Record<NutrientKey, string>),
});

/** Form values for editing an existing food. */
export function inputFromFood(food: Food): FoodInput {
  const input: FoodInput = {
    ...EMPTY_FOOD_INPUT,
    name: food.name,
    brand: food.brand ?? '',
    u: unitOf(food),
    og: isFruitVeg(food),
    pl: food.pl,
    pg: food.pg > 0 ? toInputValue(food.pg) : '',
  };
  for (const key of NUTRIENT_KEYS) input[key] = toInputValue(food[key]);
  if (!input.og) input.o = '';
  return input;
}

/** Grams of fruit & vegetables per 100 g/ml from the form: all if switched on and left empty. */
export function fruitVegFromInput(input: Pick<FoodInput, 'og' | 'o'>): number {
  if (!input.og) return 0;
  if (!input.o.trim()) return MAX_FRUIT_VEG;
  return Math.min(MAX_FRUIT_VEG, Math.max(0, parseNumber(input.o)));
}

export type FoodInputResult = { ok: true; food: Food } | { ok: false; error: 'nameMissing' };

/**
 * Builds a food from form input. Empty values count as 0; energy is computed from the
 * macronutrients if left empty; a portion is only kept if it has both a name and a size.
 */
export function foodFromInput(input: FoodInput, now: number): FoodInputResult {
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
  if (!name) return { ok: false, error: 'nameMissing' };
  const values = Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, Math.max(0, parseNumber(input[key]))]),
  ) as unknown as Nutrients;
  values.o = fruitVegFromInput(input);
  if (!input.k.trim()) values.k = Math.round(energyFromNutrients(values));
  const portionName = input.pl.trim();
  const portionSize = parseNumber(input.pg);
  const hasPortion = Boolean(portionName) && portionSize > 0;
  return {
    ok: true,
    food: {
      ...identityOf({ name, brand: input.brand }),
      u: input.u,
      ...values,
      pl: hasPortion ? portionName : '',
      pg: hasPortion ? portionSize : 0,
      ts: now,
    },
  };
}

export type FoodValueCheck =
  | { kind: 'ok' }
  | { kind: 'saturatedExceedsFat' }
  | { kind: 'sugarExceedsCarbs' }
  | { kind: 'fruitVegAbove100' }
  | { kind: 'kcalFromMacros'; kcal: number }
  | { kind: 'kcalMismatch'; kcal: number };

/**
 * Plausibility check of the values while typing (per 100 g/ml): parts cannot exceed their whole
 * (saturated fat ≤ fat, sugar ≤ carbohydrates, fruit & vegetables ≤ 100 g), and energy should
 * match the macros.
 */
export function checkFoodValues(input: Readonly<Partial<Record<NutrientKey, unknown>>>): FoodValueCheck {
  const [p, c, f, b, s, sf, o] = (['p', 'c', 'f', 'b', 's', 'sf', 'o'] as const).map((key) =>
    parseNumber(input[key]),
  );
  const kcal = energyFromNutrients({ p: p!, c: c!, f: f!, b: b! });
  const kcalText = String(input.k ?? '').trim();
  if (sf! > f! && f! > 0) return { kind: 'saturatedExceedsFat' };
  if (s! > c! && c! > 0) return { kind: 'sugarExceedsCarbs' };
  if (o! > MAX_FRUIT_VEG) return { kind: 'fruitVegAbove100' };
  if (!kcalText && kcal > 0) return { kind: 'kcalFromMacros', kcal };
  const k = parseNumber(kcalText);
  if (kcalText && kcal > 0 && Math.abs(kcal - k) / Math.max(1, k) > 0.15)
    return { kind: 'kcalMismatch', kcal };
  return { kind: 'ok' };
}

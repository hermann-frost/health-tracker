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
  MAX_NAME_LENGTH,
  normalizeBrand,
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

type NutrientField = 'k' | 'f' | 'c' | 's' | 'b' | 'p';

/** Raw values of the food form, as typed (decimal comma allowed, empty = 0). */
export interface FoodInput extends Record<NutrientField | 'pg', string> {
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
  k: '',
  f: '',
  c: '',
  s: '',
  b: '',
  p: '',
  pg: '',
});

/** Form values for editing an existing food. */
export function inputFromFood(food: Food): FoodInput {
  return {
    name: food.name,
    brand: food.brand ?? '',
    u: unitOf(food),
    og: food.og,
    pl: food.pl,
    k: toInputValue(food.k),
    f: toInputValue(food.f),
    c: toInputValue(food.c),
    s: toInputValue(food.s),
    b: toInputValue(food.b),
    p: toInputValue(food.p),
    pg: food.pg > 0 ? toInputValue(food.pg) : '',
  };
}

export type FoodInputResult = { ok: true; food: Food } | { ok: false; error: 'nameMissing' };

/**
 * Builds a food from form input. Energy is computed from the macronutrients if left empty;
 * a portion is only kept if it has both a name and a size.
 */
export function foodFromInput(input: FoodInput, now: number): FoodInputResult {
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
  if (!name) return { ok: false, error: 'nameMissing' };
  const [f, c, s, b, p] = (['f', 'c', 's', 'b', 'p'] as const).map((key) =>
    Math.max(0, parseNumber(input[key])),
  );
  const k = input.k.trim()
    ? Math.max(0, parseNumber(input.k))
    : Math.round(energyFromNutrients({ p: p!, c: c!, f: f!, b: b! }));
  const portionName = input.pl.trim();
  const portionSize = parseNumber(input.pg);
  const hasPortion = Boolean(portionName) && portionSize > 0;
  return {
    ok: true,
    food: {
      ...identityOf({ name, brand: input.brand }),
      u: input.u,
      k,
      f: f!,
      c: c!,
      s: s!,
      b: b!,
      p: p!,
      og: input.og,
      pl: hasPortion ? portionName : '',
      pg: hasPortion ? portionSize : 0,
      ts: now,
    },
  };
}

export type FoodValueCheck =
  | { kind: 'ok' }
  | { kind: 'sugarExceedsCarbs' }
  | { kind: 'kcalFromMacros'; kcal: number }
  | { kind: 'kcalMismatch'; kcal: number };

/** Plausibility check of the nutrient values while typing (per 100 g/ml). */
export function checkFoodValues(input: Readonly<Record<NutrientField, unknown>>): FoodValueCheck {
  const p = parseNumber(input.p);
  const c = parseNumber(input.c);
  const f = parseNumber(input.f);
  const b = parseNumber(input.b);
  const s = parseNumber(input.s);
  const kcal = energyFromNutrients({ p, c, f, b });
  const kcalText = String(input.k ?? '').trim();
  if (s > c && c > 0) return { kind: 'sugarExceedsCarbs' };
  if (!kcalText && kcal > 0) return { kind: 'kcalFromMacros', kcal };
  const k = parseNumber(kcalText);
  if (kcalText && kcal > 0 && Math.abs(kcal - k) / Math.max(1, k) > 0.15)
    return { kind: 'kcalMismatch', kcal };
  return { kind: 'ok' };
}

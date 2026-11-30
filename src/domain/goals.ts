/** Daily and weekly goals. */
export interface Goals {
  /** Energy (kcal/day) */
  k: number;
  /** Protein (g/day) */
  p: number;
  /** Carbohydrates (g/day) */
  c: number;
  /** Fat (g/day) */
  f: number;
  /** Saturated fat maximum (g/day, 0 = none) */
  sf: number;
  /** Sugar maximum (g/day, 0 = none) */
  s: number;
  /** Fibre minimum (g/day) */
  b: number;
  /** Fruit & vegetables (g/day) */
  o: number;
  /** Water (ml/day) */
  w: number;
  /** Steps per day */
  steps: number;
  /** Sport minutes per week */
  sportMin: number;
  /** Body height in cm (0 = unknown, needed for BMI) */
  height: number;
  /** Target weight in kg (0 = none) */
  wGoal: number;
}

export type GoalKey = keyof Goals;

/**
 * Defaults. Fibre (30 g), water (1.5 l) and fruit & vegetables (550 g) follow the DGE
 * recommendations for adults; saturated fat below 10 % of energy (24 g of 2200 kcal) and
 * 150 minutes of activity per week follow the WHO.
 */
export const DEFAULT_GOALS: Readonly<Goals> = Object.freeze({
  k: 2200,
  p: 140,
  c: 240,
  f: 70,
  sf: 24,
  s: 50,
  b: 30,
  o: 550,
  w: 1500,
  steps: 8000,
  sportMin: 150,
  height: 0,
  wGoal: 0,
});

export const GOAL_KEYS = Object.keys(DEFAULT_GOALS) as GoalKey[];

/** Goals where 0 is a valid user choice ("not set") instead of "use the default". */
const ZERO_ALLOWED: ReadonlySet<GoalKey> = new Set<GoalKey>(['sf', 's', 'height', 'wGoal']);

/** Effective goal value: the user's value, or the default if it is missing or 0. */
export function goalValue(goals: Partial<Goals>, key: GoalKey): number {
  const value = Number(goals[key]);
  if (Number.isFinite(value) && (value > 0 || (ZERO_ALLOWED.has(key) && value === 0))) return value;
  return DEFAULT_GOALS[key];
}

export interface MacroSummary {
  /** Energy implied by the macro goals */
  kcal: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  /** kcal from macros minus kcal goal */
  difference: number;
}

export function macroSummary(goals: Pick<Goals, 'k' | 'p' | 'c' | 'f'>): MacroSummary | null {
  const kcal = goals.p * 4 + goals.c * 4 + goals.f * 9;
  if (!kcal) return null;
  const pct = (x: number) => Math.round((x / kcal) * 100);
  return {
    kcal,
    proteinPct: pct(goals.p * 4),
    carbsPct: pct(goals.c * 4),
    fatPct: pct(goals.f * 9),
    difference: kcal - goals.k,
  };
}

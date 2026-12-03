/** German user-interface labels. */
import type { BpClass } from '../domain/bloodPressure';
import type { MealId } from '../domain/nutrition';
import type { RangeKey } from '../domain/ranges';
import type { Intensity, WorkoutType } from '../domain/sport';
import type { BmiCategory } from '../domain/weight';
import type { SectionKey } from '../storage/schema';
import type { SuppTime } from '../domain/supplements';

export const MEAL_LABELS: Readonly<Record<MealId, string>> = {
  b: 'Frühstück',
  l: 'Mittagessen',
  d: 'Abendessen',
  s: 'Snacks',
};

export const RANGE_LABELS: Readonly<Record<RangeKey, string>> = {
  '7': '7 T',
  '30': '30 T',
  '90': '3 M',
  '365': '1 J',
  all: 'Alle',
  custom: 'Zeitraum',
};

export const WORKOUT_LABELS: Readonly<Record<WorkoutType, string>> = {
  run: 'Laufen',
  walk: 'Gehen & Wandern',
  bike: 'Radfahren',
  swim: 'Schwimmen',
  gym: 'Krafttraining',
  fit: 'Fitness & Kurse',
  yoga: 'Yoga & Mobility',
  other: 'Sonstiges',
};

export const INTENSITY_LABELS: ReadonlyArray<[Exclude<Intensity, ''>, string]> = [
  ['l', 'leicht'],
  ['m', 'mittel'],
  ['h', 'hart'],
];

export const BMI_LABELS: Readonly<Record<BmiCategory, string>> = {
  under: 'Untergewicht',
  normal: 'Normalgewicht',
  over: 'Übergewicht',
  obese: 'Adipositas',
};

export const BP_LABELS: Readonly<Record<BpClass, string>> = {
  high: 'ab 135/85',
  low: 'niedrig',
  normal: 'unter 135/85',
};

export const BP_COLORS: Readonly<Record<BpClass, string>> = {
  high: 'var(--warn)',
  low: 'var(--wat)',
  normal: 'var(--stp)',
};

export const SECTION_INFO: ReadonlyArray<[SectionKey, string, string]> = [
  ['nut', 'Ernährung', 'Tagebuch, Wasser, Lebensmittel und Gerichte'],
  ['steps', 'Schritte', 'Aus Apple Health übernehmen oder eintragen'],
  ['sport', 'Sport', 'Laufen, Radfahren, Schwimmen, Krafttraining'],
  ['weight', 'Gewicht', 'Verlauf mit 7-Tage-Schnitt und BMI'],
  ['bp', 'Blutdruck', 'Messungen, Durchschnitte, Liste für die Praxis'],
];

export const SUPP_LABELS: Readonly<Record<SuppTime, string>> = { am: 'Morgens', pm: 'Abends' };

/** Name of the iOS Shortcut that copies the step counts (the user creates it with this name). */
export const STEPS_SHORTCUT_NAME = 'Schritte holen';

/** Amount the water field starts with, so + and − work right away (ml). */
export const DEFAULT_WATER_STEP_ML = 100;

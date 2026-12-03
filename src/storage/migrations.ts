/**
 * Versioned migrations of the stored data format.
 *
 * Every change to the shape of stored data bumps DATA_FORMAT_VERSION (schema.ts) and adds one
 * step here that upgrades documents of the previous version. The store and backup import run
 * the steps once; afterwards the data has the current shape and the rest of the app never
 * deals with old formats.
 *
 * Steps work on plain JSON (old shapes have no TypeScript types) and must not mutate their input.
 */
import { MAX_FRUIT_VEG } from '../domain/nutrition';
import { DATA_FORMAT_VERSION } from './schema';

export type JsonRecord = Record<string, unknown>;

export interface Migration {
  /** Version the step produces; it upgrades documents of version `to - 1`. */
  readonly to: number;
  readonly description: string;
  readonly up: (doc: JsonRecord) => JsonRecord;
}

/**
 * Version of documents without a version field. Data stored before versioning (this app up to
 * 0.1.0 and the earlier single-file app) has the shape of version 3.
 */
export const UNVERSIONED = 3;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Updates every record in the collection `field` of `doc` (if there is one). */
function updateRecords(
  doc: JsonRecord,
  field: string,
  update: (record: JsonRecord) => JsonRecord,
): JsonRecord {
  const collection = doc[field];
  if (!isRecord(collection)) return doc;
  const updated = Object.entries(collection).map(([id, value]) => [
    id,
    isRecord(value) ? update(value) : value,
  ]);
  return { ...doc, [field]: Object.fromEntries(updated) };
}

/** Updates every record in the list `field` of `record` (if there is one). */
function updateList(record: JsonRecord, field: string, update: (item: JsonRecord) => JsonRecord): JsonRecord {
  const list = record[field];
  if (!Array.isArray(list)) return record;
  return { ...record, [field]: list.map((item: unknown) => (isRecord(item) ? update(item) : item)) };
}

/** Sets `key` in the nested record `field` (e.g. the `per` snapshot of an entry), if it exists. */
function setNested(record: JsonRecord, field: string, key: string, value: unknown): JsonRecord {
  const nested = record[field];
  return isRecord(nested) ? { ...record, [field]: { ...nested, [key]: value } } : record;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    to: 4,
    description:
      'Saturated fat (sf): foods and the nutrient snapshots of dish ingredients and diary entries get 0 until the user enters a value.',
    up: (doc) => {
      const withFoods = updateRecords(doc, 'foods', (food) => ({ ...food, sf: 0 }));
      const withDishes = updateRecords(withFoods, 'dishes', (dish) =>
        updateList(dish, 'items', (item) => setNested(item, 'per', 'sf', 0)),
      );
      return updateRecords(withDishes, 'days', (day) =>
        updateList(day, 'entries', (entry) => setNested(entry, 'per', 'sf', 0)),
      );
    },
  },
  {
    to: 5,
    description:
      'Fruit & vegetables per food: the switch `og` becomes the amount `o` in g per 100 g/ml (100 if it was on, 0 if off).',
    up: (doc) =>
      updateRecords(doc, 'foods', ({ og, ...food }) => ({ ...food, o: og === true ? MAX_FRUIT_VEG : 0 })),
  },
];

/** Format version of a stored document or backup. */
export function versionOf(doc: JsonRecord): number {
  const version = Number(doc.v);
  return Number.isInteger(version) && version > 0 ? version : UNVERSIONED;
}

export interface MigrationResult {
  doc: JsonRecord;
  /** Version the document had */
  from: number;
  /** True if the document comes from a newer app version and was left unchanged */
  fromNewerVersion: boolean;
}

/** Upgrades a document to DATA_FORMAT_VERSION. The input is not changed. */
export function migrateDocument(input: JsonRecord): MigrationResult {
  const from = versionOf(input);
  if (from > DATA_FORMAT_VERSION) return { doc: input, from, fromNewerVersion: true };
  const doc = MIGRATIONS.filter((step) => step.to > from).reduce((current, step) => step.up(current), input);
  return { doc: { ...doc, v: DATA_FORMAT_VERSION }, from, fromNewerVersion: false };
}

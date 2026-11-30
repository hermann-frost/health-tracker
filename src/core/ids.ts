/** Short random ids for stored records, e.g. "f1k2m3abcd". Only URL- and path-safe characters. */
export function newId(prefix: string): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const RESERVED_IDS: ReadonlySet<string> = new Set(['.', '..', '__proto__', 'constructor', 'prototype']);

/** Ids accepted when importing a backup (safe as object keys, no special names). */
export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_\-.~:@+]{1,120}$/.test(value) && !RESERVED_IDS.has(value);
}

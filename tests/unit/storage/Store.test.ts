import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GOALS } from '../../../src/domain/goals';
import { DATA_FORMAT_VERSION, LEGACY_STORAGE_KEYS, STORAGE_KEY } from '../../../src/storage/schema';
import { type KeyValueStorage, Store } from '../../../src/storage/Store';

class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.items.set(key, value);
  }
}

const weight = { date: '2026-11-30', time: '07:00', kg: 82.4, note: '' };

describe('Store', () => {
  it('starts empty and persists every change as JSON', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage);
    store.load();
    expect(store.data.weights).toEqual({});
    expect(store.put('weights', 'k1', weight)).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).weights).toEqual({ k1: weight });
  });

  it('writes the format version with the data', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage);
    store.load();
    store.put('steps', '2026-11-30', 8421);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).v).toBe(DATA_FORMAT_VERSION);
  });

  it('migrates data of an older format and writes it back in the current format right away', () => {
    const storage = new MemoryStorage();
    const food = {
      name: 'Skyr natur',
      u: 'g',
      k: 63,
      f: 0.2,
      c: 4,
      s: 4,
      b: 0,
      p: 11,
      og: true,
      pl: '',
      pg: 0,
      ts: 1,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify({ foods: { f1: food } }));
    const store = new Store(storage);
    store.load();
    const { og: _switch, ...rest } = food;
    expect(store.data.foods.f1).toEqual({ ...rest, sf: 0, o: 100 });
    const written = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(written.v).toBe(DATA_FORMAT_VERSION);
    expect(written.foods.f1).toMatchObject({ sf: 0, o: 100 });
    expect(written.foods.f1).not.toHaveProperty('og');
  });

  it('does not rewrite data that is already in the current format', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: DATA_FORMAT_VERSION, steps: { '2026-11-30': 1 } }));
    const spy = vi.spyOn(storage, 'setItem');
    new Store(storage).load();
    expect(spy).not.toHaveBeenCalled();
  });

  it('starts empty if the stored JSON is not a document', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '[1,2]');
    const store = new Store(storage);
    store.load();
    expect(store.data.foods).toEqual({});
    expect(store.isPersistent).toBe(true);
  });

  it('keeps a copy of data from a newer app version', () => {
    const storage = new MemoryStorage();
    const newer = JSON.stringify({ v: DATA_FORMAT_VERSION + 1, steps: { '2026-11-30': 1 } });
    storage.setItem(STORAGE_KEY, newer);
    const store = new Store(storage);
    store.load();
    expect(store.data.steps).toEqual({ '2026-11-30': 1 });
    expect(storage.getItem(`${STORAGE_KEY}-v${DATA_FORMAT_VERSION + 1}`)).toBe(newer);
  });

  it('loads what it saved', () => {
    const storage = new MemoryStorage();
    const first = new Store(storage);
    first.load();
    first.put('steps', '2026-11-30', 8421);
    first.setGoals({ ...DEFAULT_GOALS, k: 1900 });
    const second = new Store(storage);
    second.load();
    expect(second.data.steps).toEqual({ '2026-11-30': 8421 });
    expect(second.data.goals.k).toBe(1900);
  });

  it('migrates data from the legacy key once', () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_STORAGE_KEYS[0]!, JSON.stringify({ steps: { '2026-11-01': 5000 } }));
    const store = new Store(storage);
    store.load();
    expect(store.data.steps).toEqual({ '2026-11-01': 5000 });
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).v).toBe(DATA_FORMAT_VERSION);
    expect(storage.getItem(LEGACY_STORAGE_KEYS[0]!)).not.toBeNull(); // kept as a safety copy
  });

  it('prefers the current key over legacy data', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ steps: { '2026-11-30': 1 } }));
    storage.setItem(LEGACY_STORAGE_KEYS[0]!, JSON.stringify({ steps: { '2026-11-01': 2 } }));
    const store = new Store(storage);
    store.load();
    expect(store.data.steps).toEqual({ '2026-11-30': 1 });
  });

  it('removes records and batches changes into one write', () => {
    const storage = new MemoryStorage();
    const spy = vi.spyOn(storage, 'setItem');
    const store = new Store(storage);
    store.load();
    store.batch((data) => {
      data.steps['2026-11-29'] = 1;
      data.steps['2026-11-30'] = 2;
    });
    expect(spy).toHaveBeenCalledTimes(1);
    store.remove('steps', '2026-11-29');
    expect(store.data.steps).toEqual({ '2026-11-30': 2 });
  });

  it('reports write errors and keeps working in memory', () => {
    const storage = new MemoryStorage();
    const store = new Store(storage);
    store.load();
    const onError = vi.fn();
    store.onPersistError = onError;
    storage.failWrites = true;
    expect(store.put('weights', 'k1', weight)).toBe(false);
    expect(onError).toHaveBeenCalledOnce();
    expect(store.isPersistent).toBe(false);
    expect(store.data.weights.k1).toEqual(weight);
  });

  it('keeps a copy of unreadable data instead of overwriting it', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    const store = new Store(storage);
    store.load();
    expect(store.data.foods).toEqual({});
    expect(storage.getItem(`${STORAGE_KEY}-unreadable`)).toBe('{not json');
    store.put('steps', '2026-11-30', 1);
    expect(storage.getItem(`${STORAGE_KEY}-unreadable`)).toBe('{not json');
  });

  it('works in memory without storage', () => {
    const noStorage = new Store(null);
    noStorage.load();
    expect(noStorage.isPersistent).toBe(false);
    expect(noStorage.setPrefs({ ...noStorage.data.prefs, bp: false })).toBe(false);
  });
});

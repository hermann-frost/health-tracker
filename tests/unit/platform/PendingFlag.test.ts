import { describe, expect, it } from 'vitest';
import { PendingFlag } from '../../../src/platform/PendingFlag';

class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

const MINUTE = 60_000;

describe('PendingFlag', () => {
  it('is taken once after being set', () => {
    const flag = new PendingFlag(new MemoryStorage(), 'k', 10 * MINUTE);
    expect(flag.take(0)).toBe(false);
    flag.set(1000);
    expect(flag.take(2000)).toBe(true);
    expect(flag.take(3000)).toBe(false);
  });

  it('expires', () => {
    const flag = new PendingFlag(new MemoryStorage(), 'k', 10 * MINUTE);
    flag.set(0);
    expect(flag.take(11 * MINUTE)).toBe(false);
  });

  it('survives a reload through the session storage', () => {
    const storage = new MemoryStorage();
    new PendingFlag(storage, 'k', 10 * MINUTE).set(0);
    expect(new PendingFlag(storage, 'k', 10 * MINUTE).take(MINUTE)).toBe(true);
    expect(storage.items.size).toBe(0);
  });

  it('works without storage and when storage fails', () => {
    const withoutStorage = new PendingFlag(null, 'k', MINUTE);
    withoutStorage.set(0);
    expect(withoutStorage.take(1)).toBe(true);

    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const flag = new PendingFlag(broken, 'k', MINUTE);
    flag.set(0);
    expect(flag.take(1)).toBe(true);
  });
});

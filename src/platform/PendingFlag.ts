type FlagStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Remembers for a while that the app is waiting for something to come back, e.g. steps from a
 * Shortcut. Kept in storage so it survives iOS reopening (reloading) the app on return.
 */
export class PendingFlag {
  private memory: number | null = null;

  constructor(
    private readonly storage: FlagStorage | null,
    private readonly key: string,
    private readonly maxAgeMs: number,
  ) {}

  set(now: number): void {
    this.memory = now;
    try {
      this.storage?.setItem(this.key, String(now));
    } catch {
      // memory only
    }
  }

  /** True once if the flag was set within the last `maxAgeMs`; clears it. */
  take(now: number): boolean {
    let since = this.memory;
    try {
      const stored = this.storage?.getItem(this.key);
      if (stored != null && stored !== '' && Number.isFinite(Number(stored))) since = Number(stored);
      this.storage?.removeItem(this.key);
    } catch {
      // memory only
    }
    this.memory = null;
    return since !== null && now - since >= 0 && now - since <= this.maxAgeMs;
  }
}

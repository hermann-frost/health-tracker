import { migrateDocument } from './migrations';
import {
  type AppData,
  type CollectionName,
  createEmptyData,
  DATA_FORMAT_VERSION,
  LEGACY_STORAGE_KEYS,
  normalizeData,
  type Prefs,
  STORAGE_KEY,
} from './schema';
import type { Goals } from '../domain/goals';

/** The subset of the Web Storage API the store needs (makes testing easy). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type CollectionValue<C extends CollectionName> = AppData[C][string];

/**
 * Holds all app data in memory and writes it to device storage (localStorage) after
 * every change. Nothing is ever sent over the network.
 */
export class Store {
  private state: AppData = createEmptyData();
  private persistent = true;

  /** Called when writing fails (storage full or blocked). */
  onPersistError: (() => void) | null = null;

  constructor(
    private readonly storage: KeyValueStorage | null,
    private readonly key: string = STORAGE_KEY,
    private readonly legacyKeys: readonly string[] = LEGACY_STORAGE_KEYS,
  ) {}

  /** Current data. Read freely; change it only through the store's methods. */
  get data(): AppData {
    return this.state;
  }

  /** False if the last read or write failed (e.g. storage disabled). */
  get isPersistent(): boolean {
    return this.persistent;
  }

  /**
   * Loads data. Data from a legacy key is taken over on first start; data in an older format is
   * migrated and written back in the current format right away.
   * Data is never overwritten silently: unreadable data is kept under `<key>-unreadable`,
   * data from a newer app version under `<key>-v<version>`.
   */
  load(): void {
    this.state = createEmptyData();
    let text: string | null;
    try {
      if (!this.storage) throw new Error('no storage');
      text = this.storage.getItem(this.key) ?? this.migrateLegacy();
    } catch {
      this.persistent = false;
      return;
    }
    this.persistent = true;
    if (text === null) return;
    let stored: unknown;
    try {
      stored = JSON.parse(text);
    } catch {
      this.keepCopy('unreadable', text);
      return;
    }
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return;
    const { doc, from, fromNewerVersion } = migrateDocument(stored as Record<string, unknown>);
    if (fromNewerVersion) this.keepCopy(`v${from}`, text);
    this.state = normalizeData(doc);
    if (from < DATA_FORMAT_VERSION) this.persist();
  }

  private keepCopy(suffix: string, text: string): void {
    try {
      this.storage!.setItem(`${this.key}-${suffix}`, text);
    } catch {
      this.persistent = false;
    }
  }

  private migrateLegacy(): string | null {
    for (const legacyKey of this.legacyKeys) {
      const legacy = this.storage!.getItem(legacyKey);
      if (legacy !== null) {
        this.storage!.setItem(this.key, legacy);
        return legacy;
      }
    }
    return null;
  }

  /** Inserts or replaces one record. */
  put<C extends CollectionName>(collection: C, id: string, value: CollectionValue<C>): boolean {
    (this.state[collection] as Record<string, CollectionValue<C>>)[id] = value;
    return this.persist();
  }

  remove(collection: CollectionName, id: string): boolean {
    delete (this.state[collection] as Record<string, unknown>)[id];
    return this.persist();
  }

  setGoals(goals: Goals): boolean {
    this.state.goals = { ...goals };
    return this.persist();
  }

  setPrefs(prefs: Prefs): boolean {
    this.state.prefs = { ...prefs };
    return this.persist();
  }

  /** Applies several changes and writes once. */
  batch(apply: (data: AppData) => void): boolean {
    apply(this.state);
    return this.persist();
  }

  private persist(): boolean {
    try {
      if (!this.storage) throw new Error('no storage');
      this.storage.setItem(this.key, JSON.stringify({ v: DATA_FORMAT_VERSION, ...this.state }));
      this.persistent = true;
      return true;
    } catch {
      this.persistent = false;
      this.onPersistError?.();
      return false;
    }
  }
}

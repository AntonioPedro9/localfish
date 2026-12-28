export class LruCache<K, V> {
  private readonly maxEntries: number;
  private readonly entries = new Map<K, V>();

  public constructor(maxEntries: number) {
    this.maxEntries = Math.max(0, Math.floor(maxEntries));
  }

  public get(key: K): V | undefined {
    if (this.maxEntries === 0) {
      return undefined;
    }

    const value = this.entries.get(key);
    if (value === undefined) {
      return undefined;
    }

    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  public set(key: K, value: V): void {
    if (this.maxEntries === 0) {
      return;
    }

    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, value);
  }

  public clear(): void {
    this.entries.clear();
  }
}

export class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  public runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const previousTail = this.tail;
    let releaseLock!: () => void;

    this.tail = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    return previousTail
      .catch(() => {})
      .then(operation)
      .finally(releaseLock);
  }
}

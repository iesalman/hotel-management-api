class KeyedMutex {
  constructor() {
    this.queues = new Map();
  }

  async acquire(key) {
    const strKey = String(key);
    const prevPromise = this.queues.get(strKey) || Promise.resolve();

    let release;
    const unlockPromise = new Promise((resolve) => {
      release = resolve;
    });

    const nextTail = prevPromise.then(() => unlockPromise).catch(() => unlockPromise);
    this.queues.set(strKey, nextTail);

    await prevPromise;

    return () => {
      release();
      if (this.queues.get(strKey) === nextTail) {
        this.queues.delete(strKey);
      }
    };
  }

  async runExclusive(key, task) {
    const release = await this.acquire(key);
    try {
      return await task();
    } finally {
      release();
    }
  }
}

export const roomLock = new KeyedMutex();


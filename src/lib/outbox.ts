export type OutboxItem = {
  clientId: string;
  body: string;
  files: string[];
  /** Shown while sending; not sent to the server. */
  fileNames?: string[];
  at: string;
  failed?: string;
  extra?: Record<string, unknown>;
};

/** Thrown by `send` when trying again can't help, such as a validation error. */
export class PermanentError extends Error {}

/**
 * Sends messages one at a time, in the order they were written. Connection
 * trouble is retried for as long as it takes. Each item keeps its clientId, so
 * the server stores a retried message once.
 */
export class Outbox {
  items: OutboxItem[] = [];
  private busy = false;
  private delay = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private send: (item: OutboxItem) => Promise<void>,
    private changed: (items: OutboxItem[]) => void,
    private storage?: { key: string; store: Pick<Storage, "getItem" | "setItem" | "removeItem"> },
  ) {
    try {
      this.items = JSON.parse(storage?.store.getItem(storage.key) ?? "[]");
    } catch {}
  }

  private update() {
    try {
      if (this.items.length) this.storage?.store.setItem(this.storage.key, JSON.stringify(this.items));
      else this.storage?.store.removeItem(this.storage.key);
    } catch {}
    this.changed([...this.items]);
  }

  add(item: OutboxItem) {
    this.items.push(item);
    this.update();
    void this.flush();
  }

  /** Drops an item, either because the person gave up on it or the server has it. */
  remove(clientId: string) {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.clientId !== clientId);
    if (this.items.length !== before) this.update();
  }

  retry(clientId: string) {
    this.items = this.items.map((i) => (i.clientId === clientId ? { ...i, failed: undefined } : i));
    this.update();
    void this.flush();
  }

  clear() {
    clearTimeout(this.timer);
    this.items = [];
    this.update();
  }

  /** Tries now, for example because the connection came back. */
  async flush() {
    if (this.busy) return;
    clearTimeout(this.timer);
    this.busy = true;
    try {
      for (let item; (item = this.items.find((i) => !i.failed)); ) {
        const { clientId } = item;
        try {
          await this.send(item);
          this.delay = 0;
          this.remove(clientId);
        } catch (error) {
          if (!(error instanceof PermanentError)) {
            this.delay = Math.min(15_000, this.delay * 2 || 1000);
            this.timer = setTimeout(() => void this.flush(), this.delay);
            return;
          }
          this.items = this.items.map((i) => (i.clientId === clientId ? { ...i, failed: error.message } : i));
          this.update();
        }
      }
    } finally {
      this.busy = false;
    }
  }
}

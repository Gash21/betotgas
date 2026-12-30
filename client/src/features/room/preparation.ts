import type { Look, Looks } from "../../content/looks";

const RETRY_MS = 3000;

const keyOf = ({ bike, outfit, body, helmet, build }: Look) => [bike, outfit, body, helmet, build].join(" ");

/** Downloads the bikes and clothes of everyone in the room that this phone does not have yet. */
export class Preparation {
  private riders: readonly Look[] = [];
  private readonly running = new Set<string>();
  private readonly failed = new Set<string>();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly looks: Looks, private readonly onChange: () => void) {}

  /** From 0 to 1. */
  get share(): number {
    return this.isReady ? 1 : Math.min(this.looks.shareOf(this.riders), 0.99);
  }

  /** Something that will not load holds nobody back. */
  get isReady(): boolean {
    return this.riders.every((look) => this.looks.has(look) || this.hasFailed(look));
  }

  hasFailed(look: Look): boolean {
    return this.failed.has(keyOf(look));
  }

  prepare(riders: readonly Look[]): void {
    clearTimeout(this.retryTimer);
    this.riders = riders;
    for (const look of riders) void this.fetch(look);
  }

  private async fetch(look: Look): Promise<void> {
    const key = keyOf(look);
    if (this.running.has(key) || this.looks.has(look)) return;
    this.running.add(key);
    try {
      await this.looks.add(look, this.onChange);
      this.failed.delete(key);
    } catch (error) {
      console.warn("A bike or clothes did not load", error);
      this.failed.add(key);
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.prepare(this.riders), RETRY_MS);
    }
    this.running.delete(key);
    this.onChange();
  }
}

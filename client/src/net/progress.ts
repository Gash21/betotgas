const STORAGE_KEY = "betotgas-progress";
const KEY_BYTES = 32;
const SAVE_DELAY_MS = 2000;
const FIRST_RETRY_MS = 5000;
const MAX_RETRY_MS = 300_000;
const ANSWER_TIMEOUT_MS = 10_000;
const MAX_CONFLICTS = 3;

/** Moved means another phone took this progress over with a code. */
export type ProgressState = "saved" | "waiting" | "moved";
/** Offline can be tried again. Off means that this server stores nothing. */
export type Failure = "offline" | "off" | "too_many" | "moved" | "refused";
export type TransferCode = { code: string; expiresInSeconds: number };

type Parts = Record<string, unknown>;
type Listener<Value> = (value: Value) => void;
type Answer = { status: number; body: Record<string, unknown> | null };
type Stored = { revision: number; progress: Parts };

interface Saved {
  key: string | null;
  revision: number;
  parts: Parts;
  /** Parts the server does not have yet. */
  changed: string[];
  /** A claim was sent and its answer never came, so the server may hold other progress than this phone. */
  isClaimOpen: boolean;
  hasMoved: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readSaved(): Saved {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (isObject(parsed)) saved = parsed;
  } catch {
    // Damaged or refused storage starts empty.
  }
  const { key, revision, parts, changed } = saved;
  return {
    key: typeof key === "string" && /^[0-9a-f]{64}$/.test(key) ? key : null,
    revision: Number.isInteger(revision) ? (revision as number) : 0,
    parts: isObject(parts) ? parts : {},
    changed: Array.isArray(changed) ? changed.filter((name) => typeof name === "string") : [],
    isClaimOpen: saved.isClaimOpen === true,
    hasMoved: saved.hasMoved === true,
  };
}

function createKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(KEY_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function storedIn({ body }: Answer): Stored | null {
  if (!body || !Number.isInteger(body.revision) || !isObject(body.progress)) return null;
  return { revision: body.revision as number, progress: body.progress };
}

function failureOf(answer: Answer | null): Failure {
  if (!answer) return "offline";
  const { status, body } = answer;
  if (status === 404 && body?.error === "unknown_rider") return "moved";
  if (status === 404 || status === 503) return "off";
  if (status === 429) return "too_many";
  return status >= 400 && status < 500 ? "refused" : "offline";
}

/** What a rider keeps between rides. It lives on the phone, and the server gets a copy when it can. */
export class Progress {
  private saved = readSaved();
  private canStore = true;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<unknown> = Promise.resolve();
  private lastState: ProgressState | null = null;
  private readonly partListeners = new Map<string, Listener<unknown>[]>();
  private readonly stateListeners: Listener<ProgressState>[] = [];

  get state(): ProgressState {
    if (this.saved.hasMoved) return "moved";
    return this.saved.changed.length > 0 || this.saved.isClaimOpen ? "waiting" : "saved";
  }

  get isEmpty(): boolean {
    return Object.keys(this.saved.parts).length === 0;
  }

  /** The part a feature saved, or undefined. An older version may have written it, so check it before using it. */
  get(name: string): unknown {
    return this.saved.parts[name];
  }

  /** Replaces this feature's whole part. The value must survive JSON. */
  set(name: string, value: unknown): void {
    this.saved.parts = { ...this.saved.parts, [name]: value };
    this.markChanged([name]);
    this.store();
    this.tell([name]);
    this.syncIn(SAVE_DELAY_MS);
  }

  /** Calls the listener now and whenever the part changes, also when it came from another phone. */
  watch(name: string, listener: Listener<unknown>): void {
    this.partListeners.set(name, [...(this.partListeners.get(name) ?? []), listener]);
    listener(this.get(name));
  }

  watchState(listener: Listener<ProgressState>): void {
    this.stateListeners.push(listener);
    listener(this.state);
  }

  /** Call once, after the features are listening. */
  start(): void {
    window.addEventListener("online", () => void this.sync());
    void this.sync();
  }

  /** Sends what is waiting, and otherwise asks the server for changes. */
  sync(): Promise<void> {
    clearTimeout(this.timer);
    return this.inTurn(async () => {
      const failure = await this.exchange();
      if (failure === null) {
        this.failures = 0;
        if (this.saved.changed.length > 0) this.syncIn(SAVE_DELAY_MS);
      } else if (failure !== "moved" && failure !== "refused") {
        this.syncIn(Math.min(FIRST_RETRY_MS * 2 ** this.failures++, MAX_RETRY_MS));
      }
    });
  }

  /** A code that hands this progress to another phone. Empty means there is nothing to move. */
  createCode(): Promise<TransferCode | Failure | "empty"> {
    return this.inTurn(async () => {
      if (this.isEmpty) return "empty";
      const failure = await this.exchange();
      if (failure) return failure;
      const answer = await this.call("POST", "/transfer");
      const { code, expiresInSeconds } = answer?.body ?? {};
      if (answer?.status === 200 && typeof code === "string" && typeof expiresInSeconds === "number") {
        return { code, expiresInSeconds };
      }
      const refusal = failureOf(answer);
      if (refusal === "moved") this.markMoved();
      return refusal;
    });
  }

  /** Replaces everything on this phone with the progress behind the code. After "offline", try the same code again. */
  claim(code: string): Promise<"claimed" | "bad_code" | Failure> {
    return this.inTurn(async () => {
      const wasOpen = this.saved.isClaimOpen;
      if (!wasOpen && !this.saved.hasMoved && this.saved.changed.length > 0) {
        const failure = await this.push();
        if (failure) return failure;
      }
      this.ensureKey();
      this.saved.isClaimOpen = true;
      this.store();
      if (!this.canStore) return "off";

      const answer = await this.call("POST", "/transfer/claim", { code: code.toUpperCase().replace(/[^A-Z0-9]/g, "") });
      const stored = answer?.status === 200 ? storedIn(answer) : null;
      if (stored) {
        this.adopt(stored);
        return "claimed";
      }
      if (answer?.status === 404 && answer.body?.error === "bad_code") {
        return wasOpen ? this.settleClaim("bad_code") : this.closeClaim("bad_code");
      }
      const failure = failureOf(answer);
      if (failure === "offline" || wasOpen) {
        this.syncIn(FIRST_RETRY_MS);
        return failure;
      }
      return this.closeClaim(failure);
    });
  }

  /** After the progress moved away: keeps the copy on this phone and saves it as a new rider. */
  startOver(): void {
    this.saved = { ...this.saved, key: createKey(), revision: 0, hasMoved: false, isClaimOpen: false };
    this.markChanged(Object.keys(this.saved.parts));
    this.store();
    this.syncIn(0);
  }

  private async exchange(): Promise<Failure | null> {
    if (this.saved.hasMoved) return "moved";
    if (!this.canStore) return "off";
    if (this.saved.isClaimOpen) {
      const result = await this.settleClaim(null);
      if (result !== null && result !== "claimed") return result;
    }
    if (this.saved.changed.length > 0) return this.push();
    if (!this.saved.key || this.saved.revision === 0) return null;

    const answer = await this.call("GET", "/progress");
    const stored = answer?.status === 200 ? storedIn(answer) : null;
    if (!stored) return this.fail(answer);
    if (stored.revision !== this.saved.revision) this.merge(stored);
    return this.saved.changed.length > 0 ? this.push() : null;
  }

  private async push(): Promise<Failure | null> {
    this.ensureKey();
    this.store();
    if (!this.canStore) return "off";
    for (let conflicts = 0; conflicts < MAX_CONFLICTS; conflicts++) {
      const { revision, parts } = this.saved;
      const answer = await this.call("PUT", "/progress", { revision, progress: parts });
      if (answer?.status === 200 && Number.isInteger(answer.body?.revision)) {
        this.saved.revision = answer.body!.revision as number;
        this.saved.changed = this.saved.changed.filter((name) => this.saved.parts[name] !== parts[name]);
        this.store();
        return null;
      }
      const stored = answer?.status === 409 ? storedIn(answer) : null;
      if (!stored) return this.fail(answer);
      this.merge(stored);
    }
    return "offline";
  }

  /** Parts changed here win, and the rest comes from the server. */
  private merge({ revision, progress }: Stored): void {
    const { parts, changed } = this.saved;
    // A server that went back in time was restored from a backup, so this phone has the newer copy.
    const ours = revision < this.saved.revision ? Object.keys(parts) : changed;
    const kept = Object.fromEntries(ours.map((name) => [name, parts[name]]));
    this.replaceParts({ ...progress, ...kept }, revision);
    this.markChanged(ours);
    this.store();
  }

  private adopt({ revision, progress }: Stored): void {
    this.saved = { ...this.saved, changed: [], isClaimOpen: false, hasMoved: false };
    this.replaceParts(progress, revision);
    this.store();
  }

  /** Finds out what an unanswered claim did. Everything here was saved before it, so the server's copy is complete. */
  private async settleClaim<Otherwise>(otherwise: Otherwise): Promise<Otherwise | "claimed" | Failure> {
    const answer = await this.call("GET", "/progress");
    const stored = answer?.status === 200 ? storedIn(answer) : null;
    if (!stored) {
      const failure = failureOf(answer);
      return failure === "moved" ? this.closeClaim(otherwise) : failure;
    }
    const isSame = stored.revision === this.saved.revision && JSON.stringify(stored.progress) === JSON.stringify(this.saved.parts);
    if (isSame) return this.closeClaim(otherwise);
    this.adopt(stored);
    return "claimed";
  }

  private closeClaim<Result>(result: Result): Result {
    this.saved.isClaimOpen = false;
    this.store();
    return result;
  }

  private fail(answer: Answer | null): Failure {
    const failure = failureOf(answer);
    if (failure === "moved") this.markMoved();
    return failure;
  }

  private markMoved(): void {
    this.saved.hasMoved = true;
    this.store();
  }

  private markChanged(names: readonly string[]): void {
    this.saved.changed = [...new Set([...this.saved.changed, ...names])];
  }

  private replaceParts(parts: Parts, revision: number): void {
    const before = this.saved.parts;
    this.saved.parts = parts;
    this.saved.revision = revision;
    const names = new Set([...Object.keys(before), ...Object.keys(parts)]);
    this.tell([...names].filter((name) => JSON.stringify(before[name]) !== JSON.stringify(parts[name])));
  }

  private ensureKey(): void {
    // Another tab may have made the key since this one started.
    this.saved.key ??= readSaved().key ?? createKey();
  }

  private store(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saved));
    } catch {
      // Without a kept key, every visit would leave a lost rider on the server.
      this.canStore = false;
    }
    if (this.state === this.lastState) return;
    this.lastState = this.state;
    for (const listener of this.stateListeners) listener(this.state);
  }

  private tell(names: readonly string[]): void {
    for (const name of names) {
      for (const listener of this.partListeners.get(name) ?? []) listener(this.get(name));
    }
  }

  private syncIn(milliseconds: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.sync(), milliseconds);
  }

  /** One exchange with the server at a time, so answers cannot overtake each other. */
  private inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async call(method: string, path: string, body?: unknown): Promise<Answer | null> {
    try {
      const response = await fetch(`/api${path}`, {
        method,
        headers: { authorization: `Bearer ${this.saved.key}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
      });
      const answer: unknown = await response.json().catch(() => null);
      return { status: response.status, body: isObject(answer) ? answer : null };
    } catch {
      return null;
    }
  }
}

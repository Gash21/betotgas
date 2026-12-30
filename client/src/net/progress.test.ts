import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Progress } from "./progress";

interface Rider {
  revision: number;
  progress: Record<string, unknown>;
}

/** Follows docs/STORAGE.md closely enough to test the phone against. */
class FakeServer {
  readonly riders = new Map<string, Rider>();
  readonly requests: string[] = [];
  readonly urls: string[] = [];
  isOnline = true;
  isStoring = true;
  losesNextAnswer = false;
  private transfer: { code: string; from: string; claimedBy?: string } | null = null;

  answer = async (url: string, { method, headers, body }: RequestInit): Promise<Response> => {
    if (!this.isOnline) throw new TypeError("offline");
    const key = (headers as Record<string, string>).authorization!.replace("Bearer ", "");
    this.requests.push(`${method} ${url}`);
    this.urls.push(url);
    const [status, answer] = this.isStoring ? this.handle(`${method} ${url}`, key, JSON.parse(String(body ?? "null"))) : [503, { error: "storage_off" }];
    if (this.losesNextAnswer) {
      this.losesNextAnswer = false;
      throw new TypeError("connection lost");
    }
    return new Response(JSON.stringify(answer), { status });
  };

  private handle(request: string, key: string, body: { revision: number; progress: Rider["progress"]; code: string }): [number, unknown] {
    const rider = this.riders.get(key);
    if (request === "POST /api/transfer/claim") {
      const { transfer } = this;
      if (transfer?.code !== body.code || (transfer.claimedBy ?? key) !== key) return [404, { error: "bad_code" }];
      if (!transfer.claimedBy) {
        const moved = this.riders.get(transfer.from)!;
        this.riders.delete(transfer.from);
        this.riders.set(key, moved);
        transfer.claimedBy = key;
      }
      return [200, this.riders.get(key)];
    }
    if (request === "PUT /api/progress") {
      if (!rider && body.revision !== 0) return [404, { error: "unknown_rider" }];
      if (rider && rider.revision !== body.revision) return [409, rider];
      this.riders.set(key, { revision: body.revision + 1, progress: body.progress });
      return [200, { revision: body.revision + 1 }];
    }
    if (!rider) return [404, { error: "unknown_rider" }];
    if (request === "GET /api/progress") return [200, rider];
    this.transfer = { code: "K7M2PQ9X", from: key };
    return [200, { code: "K7M2PQ9X", expiresInSeconds: 600 }];
  }

  expireCode(): void {
    this.transfer = null;
  }

  get onlyRider(): Rider {
    expect(this.riders.size).toBe(1);
    return [...this.riders.values()][0]!;
  }
}

let server: FakeServer;

/** Every phone has its own storage, and opening it again keeps that storage. */
class Phone {
  private readonly storage = new Map<string, string>();
  isStorageRefused = false;

  use(): void {
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => this.storage.get(name) ?? null,
      setItem: (name: string, value: string) => {
        if (this.isStorageRefused) throw new Error("refused");
        this.storage.set(name, value);
      },
    });
  }

  open(): Progress {
    this.use();
    return new Progress();
  }
}

async function savedOn(phone: Phone, parts: Record<string, unknown>): Promise<Progress> {
  const progress = phone.open();
  for (const [name, value] of Object.entries(parts)) progress.set(name, value);
  await progress.sync();
  return progress;
}

beforeEach(() => {
  vi.useFakeTimers();
  server = new FakeServer();
  vi.stubGlobal("fetch", server.answer);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a visitor without progress never calls the server", async () => {
  await new Phone().open().sync();
  expect(server.requests).toEqual([]);
});

test("quick changes are saved together, and the key stays out of the address", async () => {
  const progress = new Phone().open();
  progress.set("garage", { bike: "a" });
  progress.set("garage", { bike: "b" });
  expect(progress.state).toBe("waiting");
  await vi.advanceTimersByTimeAsync(2000);
  expect(server.requests).toEqual(["PUT /api/progress"]);
  expect(server.onlyRider.progress).toEqual({ garage: { bike: "b" } });
  expect(progress.state).toBe("saved");
  expect(server.urls.join()).not.toMatch(/[0-9a-f]{64}/);
});

test("changes made without signal survive a restart and are sent later", async () => {
  const phone = new Phone();
  server.isOnline = false;
  await savedOn(phone, { garage: 1 });
  const reopened = phone.open();
  expect(reopened.get("garage")).toBe(1);
  await reopened.sync();
  server.isOnline = true;
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.onlyRider.progress).toEqual({ garage: 1 });
});

test("a server without storage changes nothing for the rider", async () => {
  server.isStoring = false;
  const progress = await savedOn(new Phone(), { garage: 1 });
  expect(progress.get("garage")).toBe(1);
  expect(await progress.createCode()).toBe("off");
});

test("an outdated copy keeps both changes when they belong to different features", async () => {
  const phone = new Phone();
  const first = await savedOn(phone, { garage: 1, points: 1 });
  const second = phone.open();
  second.set("points", 2);
  await second.sync();
  const seen: unknown[] = [];
  first.watch("points", (value) => seen.push(value));
  first.set("garage", 2);
  await first.sync();
  expect(server.onlyRider.progress).toEqual({ garage: 2, points: 2 });
  expect(seen).toEqual([1, 2]);
});

test("a change made while a save is on its way is sent as well", async () => {
  const progress = new Phone().open();
  progress.set("garage", 1);
  const saving = progress.sync();
  await Promise.resolve();
  progress.set("garage", 2);
  await saving;
  await vi.advanceTimersByTimeAsync(2000);
  expect(server.onlyRider.progress).toEqual({ garage: 2 });
});

test("a server restored from an old backup gets the newer copy back", async () => {
  const phone = new Phone();
  const progress = await savedOn(phone, { garage: 1 });
  const [key, backup] = [...server.riders.entries()][0]!;
  progress.set("garage", 2);
  await progress.sync();
  server.riders.set(key, backup);
  await phone.open().sync();
  expect(server.onlyRider.progress).toEqual({ garage: 2 });
});

test("a code moves the progress, and the old phone finds out and keeps its copy", async () => {
  const [oldPhone, newPhone] = [new Phone(), new Phone()];
  const before = await savedOn(oldPhone, { garage: 1 });
  expect(await before.createCode()).toEqual({ code: "K7M2PQ9X", expiresInSeconds: 600 });

  const after = newPhone.open();
  expect(await after.claim(" k7m2-pq9x ")).toBe("claimed");
  expect(after.get("garage")).toBe(1);

  oldPhone.use();
  await before.sync();
  expect(before.state).toBe("moved");
  expect(before.get("garage")).toBe(1);
  before.set("garage", 5);
  await before.sync();
  expect(server.onlyRider.progress).toEqual({ garage: 1 });

  before.startOver();
  await vi.advanceTimersByTimeAsync(0);
  expect(before.state).toBe("saved");
  expect([...server.riders.values()].map(({ progress }) => progress)).toEqual([{ garage: 1 }, { garage: 5 }]);
});

test("nothing is lost when the answer to a claim is", async () => {
  const [oldPhone, newPhone] = [new Phone(), new Phone()];
  await (await savedOn(oldPhone, { garage: "old phone" })).createCode();
  const after = await savedOn(newPhone, { garage: "new phone" });
  server.losesNextAnswer = true;
  expect(await after.claim("K7M2PQ9X")).toBe("offline");
  server.expireCode();

  const reopened = newPhone.open();
  await reopened.sync();
  expect(reopened.get("garage")).toBe("old phone");
  expect(server.onlyRider.progress).toEqual({ garage: "old phone" });
});

test("a wrong code leaves this phone as it was", async () => {
  const progress = await savedOn(new Phone(), { garage: 1 });
  expect(await progress.claim("AAAAAAAA")).toBe("bad_code");
  expect(progress.get("garage")).toBe(1);
  expect(progress.state).toBe("saved");
});

test("a phone that cannot keep a key never creates riders", async () => {
  const phone = new Phone();
  phone.isStorageRefused = true;
  const progress = await savedOn(phone, { garage: 1 });
  expect(progress.get("garage")).toBe(1);
  expect(server.requests).toEqual([]);
});

test("an empty phone has nothing to move", async () => {
  expect(await new Phone().open().createCode()).toBe("empty");
});

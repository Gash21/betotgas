import { afterEach, expect, test, vi } from "vitest";
import { addCrickets, CRICKETS } from "./crickets";

class FakeNode {
  static live: FakeNode[] = [];
  startedAt: number | null = null;
  target: unknown = null;
  constructor(_context: unknown, readonly options: { loopStart?: number; loopEnd?: number; pan?: number }) {
    FakeNode.live.push(this);
  }
  connect<T>(target: T): T {
    this.target = target;
    return target;
  }
  start(_when: number, offset: number): void {
    this.startedAt = offset;
  }
}

const context = { decodeAudioData: async () => ({}) } as unknown as BaseAudioContext;
const destination = {} as AudioNode;

function answerWith(response: () => Promise<Response>) {
  FakeNode.live = [];
  vi.stubGlobal("fetch", response);
  for (const name of ["AudioBufferSourceNode", "GainNode", "StereoPannerNode"]) vi.stubGlobal(name, FakeNode);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("one recorded cricket sings on each side, and each repeats its own part", async () => {
  answerWith(async () => new Response(new ArrayBuffer(8)));
  await addCrickets(context, destination);
  const singing = FakeNode.live.filter(({ startedAt }) => startedAt !== null);
  expect(singing.map(({ startedAt, options }) => [startedAt, options.loopStart, options.loopEnd]))
    .toEqual(CRICKETS.map(({ start, end }) => [start, start, end]));
  const panners = FakeNode.live.filter(({ options }) => options.pan !== undefined);
  expect(panners.map(({ options }) => Math.sign(options.pan!))).toEqual([-1, 1]);
  expect(panners.every(({ target }) => target === destination)).toBe(true);
});

test("the ride goes on without crickets when the recording does not load", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const answer of [async () => new Response(null, { status: 404 }), async () => Promise.reject(new Error("offline"))]) {
    answerWith(answer);
    await addCrickets(context, destination);
    expect(FakeNode.live).toHaveLength(0);
  }
  expect(warn).toHaveBeenCalledTimes(2);
});

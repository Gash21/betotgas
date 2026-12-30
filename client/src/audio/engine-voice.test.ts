import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BIKES } from "../content/catalog";
import { EngineVoice } from "./engine-voice";

const LOOP_COUNT = 5;

class FakeNode {
  readonly gain = { value: 0, setTargetAtTime() {} };
  readonly targets: FakeNode[] = [];
  constructor(_context?: unknown, readonly options: { type?: string; frequency?: number } = {}) {}
  connect(target: FakeNode): FakeNode {
    this.targets.push(target);
    return target;
  }
  start(): void {}
  stop(): void {}
}

beforeEach(() => {
  for (const node of ["GainNode", "OscillatorNode", "BiquadFilterNode", "AudioBufferSourceNode"]) vi.stubGlobal(node, FakeNode);
});
afterEach(() => vi.unstubAllGlobals());

/** The frequency of every filter that one recorded loop passes on its way out. */
function filtersPassed(bikeId: string): number[] {
  const context = { currentTime: 0, createBuffer: () => ({ copyToChannel() {} }) };
  const speaker = new FakeNode();
  const voice = new EngineVoice(context as never, speaker as never, BIKES.get(bikeId).sound);
  const loops = Array.from({ length: LOOP_COUNT }, () => ({ rpm: 1000, buffer: {} as AudioBuffer }));
  voice.replaceLoops({ pulling: loops, coasting: loops });

  const { gain } = (voice as unknown as { pulling: { gain: FakeNode }[] }).pulling[0]!;
  const frequencies: number[] = [];
  let node = gain;
  while (node !== speaker) {
    node = node.targets[0]!;
    if (node.options.type === "peaking") frequencies.push(node.options.frequency!);
  }
  return frequencies;
}

test("a recording without a tone reaches the speaker as it was recorded", () => {
  expect(filtersPassed("matic")).toEqual([]);
});

test("a recording passes every part of the bike's tone", () => {
  const { tone } = BIKES.get("matic-sport").sound;
  expect(tone.length).toBeGreaterThan(0);
  expect(filtersPassed("matic-sport")).toEqual(tone.map(({ hertz }) => hertz));
});

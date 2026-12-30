import { afterEach, expect, test, vi } from "vitest";
import { BIKES } from "../content/catalog";
import { Sound } from "./sound";

class FakeNode {
  gain = { value: 0 };
  connect<T>(target: T): T {
    return target;
  }
  start(): void {}
}

class FakeContext {
  static latest: FakeContext;
  state = "suspended";
  sampleRate = 8000;
  destination = new FakeNode();
  resume = vi.fn(async () => void (this.state = "running"));
  createBuffer = () => ({ getChannelData: () => new Float32Array(200), copyToChannel() {} });
  constructor() {
    FakeContext.latest = this;
  }
}

afterEach(() => vi.unstubAllGlobals());

function startOnPhone(navigator: object): Sound {
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  for (const node of ["GainNode", "OscillatorNode", "BiquadFilterNode", "AudioBufferSourceNode"]) vi.stubGlobal(node, FakeNode);
  const sound = new Sound();
  sound.start(BIKES.get("matic").sound);
  return sound;
}

test("an iPhone on silent still plays the game", () => {
  const navigator = { audioSession: { type: "auto" } };
  startOnPhone(navigator);
  expect(navigator.audioSession.type).toBe("playback");
  expect(FakeContext.latest.resume).toHaveBeenCalledOnce();
});

test("sound returns after iOS interrupts it", () => {
  const sound = startOnPhone({});
  FakeContext.latest.state = "interrupted";
  sound.resume();
  expect(FakeContext.latest.resume).toHaveBeenCalledTimes(2);
  expect(FakeContext.latest.state).toBe("running");
  sound.resume();
  expect(FakeContext.latest.resume).toHaveBeenCalledTimes(2);
});

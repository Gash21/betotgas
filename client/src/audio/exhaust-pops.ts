import type { EngineSound } from "../content/catalog";
import type { Telemetry } from "../sim/ride/telemetry";

const PULLING_LOAD = 0.4;
const CLOSED_LOAD = 0.1;
const LOWEST_ENGINE_SPEED = 0.45;
/** A throttle that takes longer than this to close leaves no fuel to burn in the exhaust. */
const CLOSING_SECONDS = 0.4;
const REST_SECONDS = 1.5;

export interface Pop {
  delaySeconds: number;
  strength: number;
}

/** Decides when a closing throttle makes the exhaust pop. */
export class PopTrigger {
  private pulledAt = -Infinity;
  private poppedAt = -Infinity;

  constructor(private readonly random: () => number = Math.random) {}

  /** The pops to play from now on, which is none in most frames. */
  update({ engineSpeed, engineLoad }: Pick<Telemetry, "engineSpeed" | "engineLoad">, now: number): Pop[] {
    if (engineLoad >= PULLING_LOAD) this.pulledAt = now;
    if (engineLoad > CLOSED_LOAD || engineSpeed < LOWEST_ENGINE_SPEED) return [];
    if (now - this.pulledAt > CLOSING_SECONDS || now - this.poppedAt < REST_SECONDS) return [];
    this.poppedAt = now;
    const count = 2 + Math.round(engineSpeed * 3 * this.random());
    let delaySeconds = 0.08;
    return Array.from({ length: count }, (_, index) => {
      delaySeconds += 0.05 + this.random() * 0.16;
      return { delaySeconds, strength: engineSpeed * (0.5 + this.random() * 0.5) * 0.85 ** index };
    });
  }
}

/** One soft pop: a short burst of noise that rings the exhaust lower and longer than a firing does. */
export function popSamples(sound: EngineSound, sampleRate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(sampleRate * 0.12));
  let noise = 0;
  let peak = 0;
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    noise += (Math.random() * 2 - 1 - noise) * 0.25;
    let sample = noise * 1.6 * Math.exp(-time / 0.012);
    for (const { hertz, decaySeconds, gain } of sound.exhaust) {
      sample += Math.sin(2 * Math.PI * hertz * 0.8 * time) * Math.exp(-time / (decaySeconds * 1.6)) * gain * 0.6;
    }
    samples[index] = sample * Math.min(time / 0.001, 1);
    peak = Math.max(peak, Math.abs(samples[index]!));
  }
  return samples.map((sample) => sample / peak);
}

import type { EngineSound } from "../content/catalog";

const FIRINGS_PER_LOOP = 24;
const LOAD_LEVEL = 0.2;
const COAST_LEVEL = 0.13;

function seededNoise(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
}

/** Hertz at which a four stroke engine fires. */
export const firingRate = (rpm: number, cylinders: number) => (rpm / 120) * cylinders;

/**
 * One loop of an engine held at a steady speed. Each firing rings the exhaust, and whatever still rings at the end of
 * the loop is added to its start, so it repeats without a click.
 */
export function engineLoop(sound: EngineSound, rpm: number, isPulling: boolean, sampleRate: number): Float32Array<ArrayBuffer> {
  const interval = sampleRate / firingRate(rpm, sound.cylinders);
  const loop = new Float32Array(Math.round(interval * FIRINGS_PER_LOOP));
  const noise = seededNoise(Math.round(rpm) * 2 + Number(isPulling) + 1);
  const record = (seconds: number, sampleAt: (time: number) => number) =>
    Float32Array.from({ length: Math.min(Math.round(seconds * sampleRate), loop.length) }, (_, index) => sampleAt(index / sampleRate));
  const add = (start: number, samples: Float32Array, strength: number) => {
    for (let index = 0, position = Math.round(start) % loop.length; index < samples.length; index++) {
      loop[position]! += samples[index]! * strength;
      if (++position === loop.length) position = 0;
    }
  };

  const decayStretch = isPulling ? 1 : 1.5;
  const pitch = isPulling ? 1 : 0.82;
  const exhaust = sound.exhaust.map(({ hertz, decaySeconds, gain }) => {
    const decay = decaySeconds * decayStretch;
    return record(decay * 7, (time) => Math.sin(2 * Math.PI * hertz * pitch * time) * Math.exp(-time / decay) * gain);
  });
  const valves = record(0.008, (time) => Math.sin(2 * Math.PI * 3100 * time) * Math.exp(-time / 0.0012) * sound.valves);

  for (let firing = 0; firing < FIRINGS_PER_LOOP; firing++) {
    const start = firing * interval;
    // An engine that is held back by its own compression burns unevenly, which is heard as burble.
    const strength = isPulling ? 1 + noise() * 0.08 : 0.55 + noise() * 0.4;
    for (const tone of exhaust) add(start, tone, strength);
    add(start, record(0.03, (time) => noise() * Math.exp(-time / 0.004) * sound.crackle), strength);
    if (isPulling) add(start + interval * 0.5, record(0.02, (time) => noise() * Math.sin((time / 0.02) * Math.PI) * sound.intake), 1);
    add(start + interval * 0.25, valves, 1);
  }

  const mean = loop.reduce((sum, sample) => sum + sample, 0) / loop.length;
  const power = Math.sqrt(loop.reduce((sum, sample) => sum + (sample - mean) ** 2, 0) / loop.length);
  const level = (isPulling ? LOAD_LEVEL : COAST_LEVEL) / power;
  return loop.map((sample) => Math.tanh((sample - mean) * level * 1.6) / 1.6);
}

import type { Telemetry } from "../sim/ride/telemetry";
import type { Surface } from "../sim/road/road";

const SAMPLE_RATE = 24_000;
const LOOP_SECONDS = 3;
const HITS_PER_SECOND = 26;
const HIT_SECONDS = 0.16;
const GLIDE_SECONDS = 0.03;
const FULL_SPEED = 12;
/** How loud a bike on its side is over each surface. */
const LOUDNESS_ON: Record<Surface, number> = { dry: 1, wet: 0.8, gravel: 0.7, verge: 0.35 };

/** The parts that hit the road: hollow plastic, the frame, and bars and pegs that ring. */
const PARTS = [
  { hertz: [170, 310, 520], decaySeconds: 0.018 },
  { hertz: [240, 690, 1130], decaySeconds: 0.022 },
  { hertz: [830, 1970, 3240], decaySeconds: 0.03 },
] as const;

/** Loose hits of plastic and metal over a rough growl. A steady hiss would sound like wind. It repeats without a seam. */
export function slideSamples(sampleRate: number, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(sampleRate * LOOP_SECONDS);
  for (let hit = 0; hit < HITS_PER_SECOND * LOOP_SECONDS; hit++) {
    const start = Math.floor(random() * samples.length);
    const strength = 0.12 + 0.88 * random() ** 4;
    const { hertz, decaySeconds } = PARTS[Math.floor(random() * PARTS.length)]!;
    const detune = 0.85 + random() * 0.3;
    for (let index = 0; index < HIT_SECONDS * sampleRate; index++) {
      const time = index / sampleRate;
      const ring = hertz.reduce((sum, tone, order) => sum + Math.sin(2 * Math.PI * tone * detune * time) / (order + 1), 0);
      const grit = (random() * 2 - 1) * Math.exp(-time / 0.004);
      samples[(start + index) % samples.length]! += strength * (ring * Math.exp(-time / decaySeconds) + grit);
    }
  }
  const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  return samples.map((sample) => sample / peak);
}

/** How loud the bike clatters, on its side or along the barrier. */
export function slideLevel({ speed, isDown, barrierScrape, surface }: Telemetry): number {
  return Math.max(isDown ? LOUDNESS_ON[surface] * Math.min(speed / FULL_SPEED, 1) ** 0.7 : 0, barrierScrape * 0.8);
}

/** Bodywork dragged over the road or along the barrier. */
export class SlideVoice {
  private source: AudioBufferSourceNode;
  private readonly gain: GainNode;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode) {
    const buffer = context.createBuffer(1, SAMPLE_RATE * LOOP_SECONDS, SAMPLE_RATE);
    buffer.copyToChannel(slideSamples(SAMPLE_RATE), 0);
    this.gain = new GainNode(context, { gain: 0 });
    this.gain.connect(destination);
    this.source = this.play(buffer);
  }

  replaceLoop(loop: AudioBuffer): void {
    this.source.stop();
    this.source = this.play(loop);
  }

  private play(buffer: AudioBuffer): AudioBufferSourceNode {
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true });
    source.connect(this.gain);
    source.start();
    return source;
  }

  update(telemetry: Telemetry, isRiding: boolean): void {
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(isRiding ? slideLevel(telemetry) * 0.6 : 0, now, GLIDE_SECONDS);
    // Slower means fewer and duller hits.
    this.source.playbackRate.setTargetAtTime(0.6 + 0.5 * Math.min(telemetry.speed / FULL_SPEED, 1), now, GLIDE_SECONDS);
  }
}

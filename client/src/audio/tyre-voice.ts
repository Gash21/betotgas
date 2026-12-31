import type { Telemetry } from "../sim/ride/telemetry";

const SAMPLE_RATE = 24_000;
const LOOP_SECONDS = 2;
const SQUEAL_HERTZ = 880;
/** Share of the grip in use at which a tyre starts to complain. */
const FIRST_CHIRP = 0.82;
const MIN_SPEED = 2;
/** Loose stones are heard under a tyre that grips, too. */
const GRAVEL_CRUNCH = 0.45;
const GLIDE_SECONDS = 0.05;

export interface TyreLevels {
  squeal: number;
  /** Rubber dragged over water or grit, which hisses instead of singing. */
  hiss: number;
  scrape: number;
  /** 1 is the pitch of a tyre that only just starts to slide. */
  pitch: number;
}

const share = (value: number) => Math.min(Math.max(value, 0), 1);

/** Warns quietly near the limit, then gets louder and lower as the tyre lets go. */
export function tyreLevels(telemetry: Telemetry): TyreLevels {
  const { speed, gripUse, frontSlip, rearSlip, pegScrape, isDown, surface } = telemetry;
  const slide = Math.max(frontSlip, rearSlip);
  const rolling = isDown ? 0 : share((speed - MIN_SPEED) / 6);
  const warning = share((gripUse - FIRST_CHIRP) / (1 - FIRST_CHIRP));
  const complaint = rolling * share(warning ** 2 * 0.35 + slide * 0.65);
  return {
    squeal: surface === "dry" ? complaint : 0,
    hiss: surface === "dry" ? complaint * 0.25 : Math.max(complaint, surface === "gravel" ? rolling * GRAVEL_CRUNCH : 0),
    scrape: rolling * pegScrape,
    pitch: 1.08 - slide * 0.22,
  };
}

/** A tone that wavers like rubber catching and letting go. It repeats without a seam. */
export function squealSamples(sampleRate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(sampleRate * LOOP_SECONDS);
  const wobble = [[3, 0.9], [7, 0.55], [17, 0.3], [41, 0.12]] as const;
  for (let index = 0; index < samples.length; index++) {
    const turn = (2 * Math.PI * index) / samples.length;
    const waver = wobble.reduce((sum, [cycles, depth], order) => sum + Math.sin(turn * cycles + order * 1.7) * depth, 0);
    const flutter = 0.75 + 0.25 * Math.sin(turn * 23 + Math.sin(turn * 5) * 2);
    const phase = turn * SQUEAL_HERTZ * LOOP_SECONDS + waver * 6;
    samples[index] = flutter * (Math.sin(phase) * 0.5 + Math.sin(phase * 2) * 0.28 + Math.sin(phase * 3) * 0.16 + Math.sin(phase * 5) * 0.06);
  }
  return samples;
}

/** The song of the tyres near their limit, and of a footrest on the road. */
export class TyreVoice {
  private readonly squeal: AudioBufferSourceNode;
  private readonly squealGain: GainNode;
  private readonly hissGain: GainNode;
  private readonly scrapeGain: GainNode;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, noise: AudioNode) {
    const silent = () => {
      const gain = new GainNode(context, { gain: 0 });
      gain.connect(destination);
      return gain;
    };
    const buffer = context.createBuffer(1, SAMPLE_RATE * LOOP_SECONDS, SAMPLE_RATE);
    buffer.copyToChannel(squealSamples(SAMPLE_RATE), 0);
    this.squeal = new AudioBufferSourceNode(context, { buffer, loop: true });
    this.squealGain = silent();
    this.squeal.connect(this.squealGain);
    this.squeal.start();

    this.hissGain = silent();
    noise.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 2300, Q: 0.8 })).connect(this.hissGain);
    this.scrapeGain = silent();
    for (const frequency of [1900, 3300, 5100]) {
      noise.connect(new BiquadFilterNode(context, { type: "bandpass", frequency, Q: 14 })).connect(this.scrapeGain);
    }
  }

  update(telemetry: Telemetry, isRiding: boolean): void {
    const { squeal, hiss, scrape, pitch } = tyreLevels(telemetry);
    const glide = (parameter: AudioParam, value: number) =>
      parameter.setTargetAtTime(value, this.context.currentTime, GLIDE_SECONDS);
    glide(this.squeal.playbackRate, pitch);
    glide(this.squealGain.gain, isRiding ? squeal * 0.3 : 0);
    glide(this.hissGain.gain, isRiding ? hiss * 0.35 : 0);
    glide(this.scrapeGain.gain, isRiding ? scrape * 0.7 : 0);
  }
}

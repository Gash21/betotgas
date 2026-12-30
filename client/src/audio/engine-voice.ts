import type { EngineSound } from "../content/catalog";
import type { Telemetry } from "../sim/ride/telemetry";
import { engineLoop } from "./engine-loop";
import type { EngineLoop, EngineLoops } from "./engine-recording";
import { PopTrigger, popSamples } from "./exhaust-pops";

/** Share of the way from idle to the limiter at which each loop was made. */
const LAYERS = [0, 0.18, 0.4, 0.68, 1];
const GLIDE_SECONDS = 0.05;
const POP_LEVEL = 0.45;
/** Enough for every tone of an engine, at half the work of the usual 44100 or 48000. */
const LOOP_SAMPLE_RATE = 24_000;

/** Equal power, so the loudness holds while one loop hands over to the next. */
export function layerGains(engineSpeed: number): number[] {
  return LAYERS.map((layer, index) => {
    const below = LAYERS[index - 1] ?? layer - 1;
    const above = LAYERS[index + 1] ?? layer + 1;
    const nearness = engineSpeed < layer ? (engineSpeed - below) / (layer - below) : (above - engineSpeed) / (above - layer);
    return Math.sin((Math.min(Math.max(nearness, 0), 1) * Math.PI) / 2);
  });
}

interface Layer {
  rpm: number;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class EngineVoice {
  private pulling: Layer[];
  private coasting: Layer[];
  private readonly output: GainNode;
  private readonly whine: OscillatorNode;
  private readonly whineGain: GainNode;
  private readonly pop: AudioBuffer;
  private readonly popGain: GainNode;
  private readonly popTrigger = new PopTrigger();

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, private readonly sound: EngineSound) {
    this.output = new GainNode(context, { gain: 0 });
    this.output.connect(destination);
    this.pulling = LAYERS.map((share) => this.synthesizeLayer(share, true));
    this.coasting = LAYERS.map((share) => this.synthesizeLayer(share, false));
    this.pop = this.bufferOf(popSamples(sound, LOOP_SAMPLE_RATE));
    this.popGain = new GainNode(context, { gain: 0 });
    this.popGain.connect(this.output);
    this.whine = new OscillatorNode(context, { type: "triangle", frequency: 200 });
    this.whineGain = new GainNode(context, { gain: 0 });
    this.whine.connect(this.whineGain).connect(this.output);
    this.whine.start();
  }

  /** Fades from the synthesized loops to recorded ones, which arrive after the ride has started. */
  replaceLoops({ pulling, coasting }: EngineLoops): void {
    for (const { source, gain } of [...this.pulling, ...this.coasting]) {
      this.glide(gain.gain, 0);
      source.stop(this.context.currentTime + GLIDE_SECONDS * 8);
    }
    const muffler = this.createMuffler();
    this.pulling = pulling.map((loop) => this.playLoop(loop, muffler));
    this.coasting = coasting.map((loop) => this.playLoop(loop, muffler));
  }

  update(telemetry: Telemetry, isRunning: boolean): void {
    const { engineSpeed, engineLoad, engineBraking, speed } = telemetry;
    const rpm = this.rpmAt(engineSpeed);
    const gains = layerGains(engineSpeed);
    const pull = Math.sin((engineLoad * Math.PI) / 2);
    const coast = Math.cos((engineLoad * Math.PI) / 2);
    gains.forEach((gain, index) => {
      for (const [layers, share] of [[this.pulling, pull], [this.coasting, coast]] as const) {
        const layer = layers[index]!;
        this.glide(layer.source.playbackRate, rpm / layer.rpm);
        this.glide(layer.gain.gain, gain * share);
      }
    });
    this.glide(this.popGain.gain, coast * POP_LEVEL);
    for (const { delaySeconds, strength } of this.popTrigger.update(telemetry, this.context.currentTime)) {
      const source = new AudioBufferSourceNode(this.context, { buffer: this.pop, playbackRate: 0.85 + strength * 0.3 });
      source.connect(new GainNode(this.context, { gain: strength })).connect(this.popGain);
      source.start(this.context.currentTime + delaySeconds);
    }
    this.glide(this.whine.frequency, 160 + speed * 38);
    this.glide(this.whineGain.gain, Math.min(speed / 12, 1) * (0.006 + engineBraking * 0.05) * this.sound.beltWhine);
    this.glide(this.output.gain, isRunning ? 0.75 + engineSpeed * 0.35 : 0);
  }

  stop(): void {
    for (const { source } of [...this.pulling, ...this.coasting]) source.stop();
    this.whine.stop();
    this.output.disconnect();
  }

  private rpmAt(engineSpeed: number): number {
    return this.sound.idleRpm + engineSpeed * (this.sound.limiterRpm - this.sound.idleRpm);
  }

  private synthesizeLayer(share: number, isPulling: boolean): Layer {
    const rpm = this.rpmAt(share);
    return this.playLoop({ rpm, buffer: this.bufferOf(engineLoop(this.sound, rpm, isPulling, LOOP_SAMPLE_RATE)) });
  }

  private bufferOf(samples: Float32Array<ArrayBuffer>): AudioBuffer {
    const buffer = this.context.createBuffer(1, samples.length, LOOP_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    return buffer;
  }

  /** The way in to a chain of filters that gives the shared recording this bike's own tone. */
  private createMuffler(): AudioNode {
    return this.sound.tone.reduceRight<AudioNode>((next, { hertz, sharpness, decibels }) => {
      const filter = new BiquadFilterNode(this.context, { type: "peaking", frequency: hertz, Q: sharpness, gain: decibels });
      filter.connect(next);
      return filter;
    }, this.output);
  }

  private playLoop({ rpm, buffer }: EngineLoop, destination: AudioNode = this.output): Layer {
    const { context } = this;
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(gain).connect(destination);
    source.start();
    return { rpm, source, gain };
  }

  private glide(parameter: AudioParam, value: number): void {
    parameter.setTargetAtTime(value, this.context.currentTime, GLIDE_SECONDS);
  }
}

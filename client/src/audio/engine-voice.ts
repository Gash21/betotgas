import type { EngineSound } from "../content/catalog";
import type { Telemetry } from "../sim/ride/telemetry";
import { engineLoop } from "./engine-loop";

/** Share of the way from idle to the limiter at which each loop was made. */
const LAYERS = [0, 0.18, 0.4, 0.68, 1];
const GLIDE_SECONDS = 0.05;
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
  private readonly pulling: Layer[];
  private readonly coasting: Layer[];
  private readonly output: GainNode;
  private readonly whine: OscillatorNode;
  private readonly whineGain: GainNode;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, private readonly sound: EngineSound) {
    this.output = new GainNode(context, { gain: 0 });
    this.output.connect(destination);
    this.pulling = LAYERS.map((share) => this.createLayer(share, true));
    this.coasting = LAYERS.map((share) => this.createLayer(share, false));
    this.whine = new OscillatorNode(context, { type: "triangle", frequency: 200 });
    this.whineGain = new GainNode(context, { gain: 0 });
    this.whine.connect(this.whineGain).connect(this.output);
    this.whine.start();
  }

  update({ engineSpeed, engineLoad, engineBraking, speed }: Telemetry, isRunning: boolean): void {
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

  private createLayer(share: number, isPulling: boolean): Layer {
    const { context } = this;
    const rpm = this.rpmAt(share);
    const samples = engineLoop(this.sound, rpm, isPulling, LOOP_SAMPLE_RATE);
    const buffer = context.createBuffer(1, samples.length, LOOP_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(gain).connect(this.output);
    source.start();
    return { rpm, source, gain };
  }

  private glide(parameter: AudioParam, value: number): void {
    parameter.setTargetAtTime(value, this.context.currentTime, GLIDE_SECONDS);
  }
}

import type { EngineSound } from "../content/catalog";
import type { Telemetry } from "../sim/ride/telemetry";
import { loadCrashRecording } from "./crash-recording";
import { loadRecording } from "./engine-recording";
import { EngineVoice } from "./engine-voice";
import { KnockVoice } from "./knock-voice";
import { SlideVoice } from "./slide-voice";
import { TyreVoice } from "./tyre-voice";

export interface SoundState {
  telemetry: Telemetry;
  isHonking: boolean;
  isRiding: boolean;
}

interface Output {
  context: AudioContext;
  master: GainNode;
}

/** Other sounds connect here, so mute, suspend and resume reach them too. Null until the first ride starts. */
export let output: Output | null = null;

interface Voices extends Output {
  tyres: TyreVoice;
  knocks: KnockVoice;
  slide: SlideVoice;
  hornGain: GainNode;
}

/** Every sound is synthesized, except the crickets, and a single cylinder exhaust and a crash once their recordings have loaded. */
export class Sound {
  private voices: Voices | null = null;
  private engine: EngineVoice | null = null;
  private engineSound: EngineSound | null = null;
  private isMuted = false;

  /** Browsers only allow audio after a tap. */
  start(engineSound: EngineSound): void {
    if (!this.voices) {
      ignoreSilentSwitch();
      this.voices = output = createVoices();
      this.setMuted(this.isMuted);
      void this.addCrashRecording(this.voices);
    }
    if (engineSound !== this.engineSound) {
      this.engine?.stop();
      this.engine = new EngineVoice(this.voices.context, this.voices.master, engineSound);
      this.engineSound = engineSound;
      void this.addRecording(this.engine, this.voices.context, engineSound);
    }
    this.resume();
  }

  private async addCrashRecording({ context, knocks, slide }: Voices): Promise<void> {
    try {
      const recording = await loadCrashRecording(context);
      knocks.replaceCrashes(recording.impacts);
      slide.replaceLoop(recording.slide);
    } catch (error) {
      console.warn("Falling on with the synthesized crash", error);
    }
  }

  private async addRecording(engine: EngineVoice, context: AudioContext, engineSound: EngineSound): Promise<void> {
    const loops = await loadRecording(context, engineSound).catch((error: unknown) => {
      console.warn("Riding on with the synthesized engine", error);
      return null;
    });
    if (loops && engine === this.engine) engine.replaceLoops(loops);
  }

  suspend(): void {
    void this.voices?.context.suspend();
  }

  resume(): void {
    if (this.voices?.context.state !== "running") this.voices?.context.resume().catch(() => {});
  }

  update({ telemetry, isHonking, isRiding }: SoundState): void {
    if (!this.voices) return;
    const { context, tyres, knocks, slide, hornGain } = this.voices;
    const glide = (parameter: AudioParam, value: number, seconds: number) =>
      parameter.setTargetAtTime(value, context.currentTime, seconds);
    this.engine?.update(telemetry, isRiding);
    tyres.update(telemetry, isRiding);
    knocks.update(telemetry, isRiding);
    slide.update(telemetry, isRiding);
    glide(hornGain.gain, isHonking ? 0.14 : 0, 0.01);
  }

  setMuted(isMuted: boolean): void {
    this.isMuted = isMuted;
    if (this.voices) this.voices.master.gain.value = isMuted ? 0 : 0.8;
  }
}

/** An iPhone on silent mutes web audio unless the page says it plays media. */
function ignoreSilentSwitch(): void {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = "playback";
}

function createVoices(): Voices {
  const context = new AudioContext();
  const master = new GainNode(context);
  master.connect(context.destination);
  const silent = () => {
    const gain = new GainNode(context, { gain: 0 });
    gain.connect(master);
    return gain;
  };

  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  const noise = new AudioBufferSourceNode(context, { buffer, loop: true });
  const tyres = new TyreVoice(context, master, noise);
  const knocks = new KnockVoice(context, master, noise);
  const slide = new SlideVoice(context, master);

  const hornGain = silent();
  const horn = [410, 516].map((frequency) => new OscillatorNode(context, { type: "square", frequency }));
  const hornFilter = new BiquadFilterNode(context, { type: "lowpass", frequency: 1800 });
  hornFilter.connect(hornGain);
  for (const oscillator of horn) oscillator.connect(hornFilter);

  for (const source of [noise, ...horn]) source.start();
  return { context, master, tyres, knocks, slide, hornGain };
}

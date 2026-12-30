import type { EngineSound } from "../content/catalog";
import type { Telemetry } from "../sim/ride/telemetry";
import { loadRecording } from "./engine-recording";
import { EngineVoice } from "./engine-voice";

export interface SoundState {
  telemetry: Telemetry;
  isHonking: boolean;
  isRiding: boolean;
}

interface Voices {
  context: AudioContext;
  master: GainNode;
  windGain: GainNode;
  skidGain: GainNode;
  hornGain: GainNode;
}

/** Every sound is synthesized, except the exhaust of a single cylinder engine once its recording has loaded. */
export class Sound {
  private voices: Voices | null = null;
  private engine: EngineVoice | null = null;
  private engineSound: EngineSound | null = null;
  private isMuted = false;

  /** Browsers only allow audio after a tap. */
  start(engineSound: EngineSound): void {
    if (!this.voices) {
      ignoreSilentSwitch();
      this.voices = createVoices();
      this.setMuted(this.isMuted);
    }
    if (engineSound !== this.engineSound) {
      this.engine?.stop();
      this.engine = new EngineVoice(this.voices.context, this.voices.master, engineSound);
      this.engineSound = engineSound;
      void this.addRecording(this.engine, this.voices.context, engineSound);
    }
    this.resume();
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
    const { speed, frontSlip, rearSlip } = telemetry;
    const { context, windGain, skidGain, hornGain } = this.voices;
    const glide = (parameter: AudioParam, value: number, seconds: number) =>
      parameter.setTargetAtTime(value, context.currentTime, seconds);
    this.engine?.update(telemetry, isRiding);
    glide(windGain.gain, isRiding ? Math.min((speed / 30) ** 2, 1) * 0.2 : 0, 0.15);
    glide(skidGain.gain, isRiding && speed > 2 ? Math.max(frontSlip, rearSlip) * 0.25 : 0, 0.04);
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
  const windGain = silent();
  noise.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 520, Q: 0.5 })).connect(windGain);
  const skidGain = silent();
  noise.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 1500, Q: 5 })).connect(skidGain);

  const hornGain = silent();
  const horn = [410, 516].map((frequency) => new OscillatorNode(context, { type: "square", frequency }));
  const hornFilter = new BiquadFilterNode(context, { type: "lowpass", frequency: 1800 });
  hornFilter.connect(hornGain);
  for (const oscillator of horn) oscillator.connect(hornFilter);

  for (const source of [noise, ...horn]) source.start();
  return { context, master, windGain, skidGain, hornGain };
}

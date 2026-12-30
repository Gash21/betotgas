const IDLE_HERTZ = 34;
const HERTZ_PER_SPEED = 4.6;

export interface SoundState {
  speed: number;
  throttle: number;
  slide: number;
  isHonking: boolean;
  isRiding: boolean;
}

interface Voices {
  context: AudioContext;
  master: GainNode;
  engine: OscillatorNode[];
  engineFilter: BiquadFilterNode;
  engineGain: GainNode;
  windGain: GainNode;
  skidGain: GainNode;
  hornGain: GainNode;
}

/** Every sound is synthesized, so there are no audio files to download. */
export class Sound {
  private voices: Voices | null = null;
  private isMuted = false;

  /** Browsers only allow audio after a tap. */
  start(): void {
    if (!this.voices) {
      ignoreSilentSwitch();
      this.voices = createVoices();
      this.setMuted(this.isMuted);
    }
    this.resume();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  suspend(): void {
    void this.voices?.context.suspend();
  }

  resume(): void {
    if (this.voices?.context.state !== "running") this.voices?.context.resume().catch(() => {});
  }

  update({ speed, throttle, slide, isHonking, isRiding }: SoundState): void {
    if (!this.voices) return;
    const { context, engine, engineFilter, engineGain, windGain, skidGain, hornGain } = this.voices;
    const glide = (parameter: AudioParam, value: number, seconds: number) =>
      parameter.setTargetAtTime(value, context.currentTime, seconds);
    const hertz = IDLE_HERTZ + speed * HERTZ_PER_SPEED + throttle * 14;
    engine.forEach((oscillator, index) => glide(oscillator.frequency, hertz * (index + 1) * (1 + index * 0.004), 0.06));
    glide(engineFilter.frequency, 260 + throttle * 700 + speed * 25, 0.08);
    glide(engineGain.gain, isRiding ? 0.1 + throttle * 0.12 : 0, 0.08);
    glide(windGain.gain, isRiding ? Math.min((speed / 30) ** 2, 1) * 0.2 : 0, 0.15);
    glide(skidGain.gain, isRiding && speed > 2 ? slide * 0.25 : 0, 0.04);
    glide(hornGain.gain, isHonking ? 0.14 : 0, 0.01);
  }

  private setMuted(isMuted: boolean): void {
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

  const engineGain = silent();
  const engineFilter = new BiquadFilterNode(context, { type: "lowpass", frequency: 300, Q: 2 });
  engineFilter.connect(engineGain);
  const engine = [new OscillatorNode(context, { type: "sawtooth" }), new OscillatorNode(context, { type: "square" })];
  for (const oscillator of engine) oscillator.connect(engineFilter);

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

  for (const source of [...engine, noise, ...horn]) source.start();
  return { context, master, engine, engineFilter, engineGain, windGain, skidGain, hornGain };
}

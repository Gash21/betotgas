import type { HornSound } from "../content/catalog";

export const HORN_LEVEL = 0.14;
const GLIDE_SECONDS = 0.01;
const FADE_SECONDS = 0.08;

export class HornVoice {
  private readonly notes: OscillatorNode[];
  private readonly volume: GainNode;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, { hertz, brightness }: HornSound) {
    this.volume = new GainNode(context, { gain: 0 });
    this.volume.connect(destination);
    const dull = new BiquadFilterNode(context, { type: "lowpass", frequency: brightness });
    dull.connect(this.volume);
    this.notes = hertz.map((frequency) => new OscillatorNode(context, { type: "square", frequency }));
    for (const note of this.notes) {
      note.connect(dull);
      note.start();
    }
  }

  update(level: number): void {
    this.volume.gain.setTargetAtTime(level, this.context.currentTime, GLIDE_SECONDS);
  }

  stop(onSilent?: () => void): void {
    this.update(0);
    this.notes[0]!.onended = () => {
      this.volume.disconnect();
      onSilent?.();
    };
    for (const note of this.notes) note.stop(this.context.currentTime + FADE_SECONDS);
  }
}

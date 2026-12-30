import cricketUrl from "./recordings/cricket.mp3?url";

/** Low, because a real cricket is far off in the grass and never stops. */
const LEVEL = 0.07;

/**
 * Two parts of one recording, in seconds. Each begins and ends in a rest between chirps, so it repeats without a click.
 * The lengths rarely line up, so the pair takes minutes to repeat.
 */
export const CRICKETS = [
  { start: 0.1, end: 11.9, pan: -0.6 },
  { start: 12.1, end: 21.2, pan: 0.7 },
];

/** Rides on without crickets when the recording does not load. */
export async function addCrickets(context: BaseAudioContext, destination: AudioNode): Promise<void> {
  try {
    const response = await fetch(cricketUrl);
    if (!response.ok) throw new Error(`Cricket recording answered ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    for (const { start, end, pan } of CRICKETS) {
      const cricket = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: start, loopEnd: end });
      cricket.connect(new GainNode(context, { gain: LEVEL })).connect(new StereoPannerNode(context, { pan })).connect(destination);
      cricket.start(0, start);
    }
  } catch (error) {
    console.warn("Riding on without crickets", error);
  }
}

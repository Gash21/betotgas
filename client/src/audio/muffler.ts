import type { EngineSound } from "../content/catalog";

/** The way in to a chain of filters that gives the shared recording one bike's own tone. */
export function mufflerInto(context: BaseAudioContext, destination: AudioNode, { tone }: EngineSound): AudioNode {
  return tone.reduceRight<AudioNode>((next, { hertz, sharpness, decibels }) => {
    const filter = new BiquadFilterNode(context,{ type: "peaking", frequency: hertz, Q: sharpness, gain: decibels });
    filter.connect(next);
    return filter;
  }, destination);
}

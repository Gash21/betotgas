import type { EngineSound } from "../content/catalog";
import { oncePerContext } from "./once-per-context";
import singleCylinderUrl from "./recordings/single-cylinder.mp3?url";

/** Where one loop sits in the file. Times are whole hundredths, so they fall on whole samples at 44100 and 48000. */
interface LoopSpan {
  rpm: number;
  start: number;
  seconds: number;
}

export interface EngineLoop {
  rpm: number;
  buffer: AudioBuffer;
}

/** One loop for each engine speed layer, from idle to the limiter. */
export interface EngineLoops {
  pulling: EngineLoop[];
  coasting: EngineLoop[];
}

/** Each loop runs on for 0.1 s at both ends, which hides the silence that MP3 decoders add. */
export const SINGLE_CYLINDER: { url: string; pulling: LoopSpan[]; coasting: LoopSpan[] } = {
  url: singleCylinderUrl,
  pulling: [
    { rpm: 1694, start: 0.1, seconds: 1.7 },
    { rpm: 3000, start: 2, seconds: 1.2 },
    { rpm: 4500, start: 3.4, seconds: 1.2 },
    { rpm: 6500, start: 4.8, seconds: 1.2 },
    { rpm: 8800, start: 6.2, seconds: 1.2 },
  ],
  coasting: [
    { rpm: 1694, start: 7.6, seconds: 1.7 },
    { rpm: 3000, start: 9.5, seconds: 1.2 },
    { rpm: 4500, start: 10.9, seconds: 1.2 },
    { rpm: 6500, start: 12.3, seconds: 1.2 },
    { rpm: 8800, start: 13.7, seconds: 1.2 },
  ],
};

export function cutLoop(samples: Float32Array<ArrayBuffer>, sampleRate: number, { start, seconds }: Omit<LoopSpan, "rpm">): Float32Array<ArrayBuffer> {
  const first = Math.round(start * sampleRate);
  return samples.slice(first, first + Math.round(seconds * sampleRate));
}

/** Nothing when there is no recording of this kind of engine. */
export async function loadRecording(context: BaseAudioContext, sound: EngineSound): Promise<EngineLoops | null> {
  return sound.cylinders === 1 && sound.strokes !== 2 ? loadSingleCylinder(context) : null;
}

const loadSingleCylinder = oncePerContext(async (context): Promise<EngineLoops> => {
  const response = await fetch(SINGLE_CYLINDER.url);
  if (!response.ok) throw new Error(`Engine recording answered ${response.status}`);
  const recording = await context.decodeAudioData(await response.arrayBuffer());
  const samples = recording.getChannelData(0);
  const cut = (span: LoopSpan): EngineLoop => {
    const loop = cutLoop(samples, recording.sampleRate, span);
    const buffer = context.createBuffer(1, loop.length, recording.sampleRate);
    buffer.copyToChannel(loop, 0);
    return { rpm: span.rpm, buffer };
  };
  return { pulling: SINGLE_CYLINDER.pulling.map(cut), coasting: SINGLE_CYLINDER.coasting.map(cut) };
});

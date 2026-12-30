import { cutLoop } from "./engine-recording";
import { oncePerContext } from "./once-per-context";
import crashUrl from "./recordings/crash.mp3?url";

const IMPACTS = [0, 1.2, 2.4].map((start) => ({ start, seconds: 1.1 }));
/** Runs on for 0.1 s at both ends, like the engine loops. */
const SLIDE = { start: 3.7, seconds: 4 };

export interface CrashRecording {
  impacts: AudioBuffer[];
  /** A loop of a bike that slides on its side. */
  slide: AudioBuffer;
}

export const loadCrashRecording = oncePerContext(async (context): Promise<CrashRecording> => {
  const response = await fetch(crashUrl);
  if (!response.ok) throw new Error(`Crash recording answered ${response.status}`);
  const recording = await context.decodeAudioData(await response.arrayBuffer());
  const cut = (span: { start: number; seconds: number }) => {
    const samples = cutLoop(recording.getChannelData(0), recording.sampleRate, span);
    const buffer = context.createBuffer(1, samples.length, recording.sampleRate);
    buffer.copyToChannel(samples, 0);
    return buffer;
  };
  return { impacts: IMPACTS.map(cut), slide: cut(SLIDE) };
});

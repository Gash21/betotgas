import { BIKES } from "../content/catalog";
import type { RideState } from "../sim/ride/bike";
import type { Road } from "../sim/road/road";
import type { RouteSpec } from "../sim/road/route";
import { engineLoop } from "./engine-loop";
import { output } from "./sound";

/** Enough for wind, rain and insects, at half the work of the usual 44100 or 48000. */
const SAMPLE_RATE = 24_000;
const NOISE_SECONDS = 4;

const WIND_LEVEL = 0.175;
/** Share of the wind that a fallen rider still hears. */
const WIND_NEAR_GROUND = 0.2;
const HISS_LEVEL = 0.085;
const DROPS_LEVEL = 0.15;
const INSECTS_LEVEL = 0.09;
const BIRDS_LEVEL = 0.2;
const FRIEND_LEVEL = 0.28;

/** The same as the rain on screen. */
const RAIN_FADE_LENGTH = 40;
const FULL_WIND_SPEED = 30;
const NATURE_FADE_START = 5;
const NATURE_FADE_END = 16;

const EARSHOT = 70;
/** Past earshot, so a friend at the edge does not start and stop. */
const RELEASE_DISTANCE = 80;
const FRIEND_RPM = 4500;
const RELEASE_SECONDS = 0.6;

type Random = () => number;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function smoothstep(value: number, start: number, end: number): number {
  const share = clamp((value - start) / (end - start), 0, 1);
  return share * share * (3 - 2 * share);
}

export const windLevel = (speed: number) => clamp(speed / FULL_WIND_SPEED, 0, 1);
export const windHertz = (speed: number) => 320 + windLevel(speed) * 900;

/** Around 1. The waves never line up, so the gusts do not repeat. */
export const gustAt = (seconds: number) =>
  1 + 0.16 * Math.sin(seconds * 0.71) + 0.11 * Math.sin(seconds * 1.37 + 1) + 0.07 * Math.sin(seconds * 2.93 + 2);

export const rainLevel = (s: number, { start, end }: RouteSpec["wetZone"]) =>
  smoothstep(s, start - RAIN_FADE_LENGTH, start) * (1 - smoothstep(s, end, end + RAIN_FADE_LENGTH));

/** Wind covers the birds and insects at speed, and they hide from the rain. */
export const natureLevel = (speed: number, rain: number) =>
  (1 - smoothstep(speed, NATURE_FADE_START, NATURE_FADE_END)) * (1 - rain) ** 2;

/** -1 is the left ear and 1 the right, for a bike so many metres ahead and to the right. */
export const panOf = (ahead: number, side: number) => side / (Math.hypot(ahead, side) + 0.4);

/** 1 beside the rider and 0 out of earshot. */
export const closenessOf = (distance: number) =>
  Math.max(1 - (distance / EARSHOT) ** 2, 0) / (1 + (distance / 8) ** 2);

/** Above 1 while a bike comes closer. Twice the real shift, since riders in a group pass each other slowly. */
export const passingPitch = (ahead: number, distance: number, speedAdvantage: number) =>
  clamp(1 - (2 * speedAdvantage * ahead) / (distance + 3) / 340, 0.88, 1.12);

export interface Note {
  /** Seconds after the song starts. */
  start: number;
  seconds: number;
  fromHertz: number;
  toHertz: number;
  strength: number;
}

/** One short song. A bird repeats a theme with small changes, and the next song has another theme. */
export function birdSong(random: Random = Math.random): Note[] {
  const theme = Array.from({ length: 1 + Math.floor(random() * 3) }, () => {
    const fromHertz = 2300 + random() * 1900;
    return { fromHertz, toHertz: fromHertz * (0.78 + random() * 0.5), seconds: 0.05 + random() * 0.13 };
  });
  const repeats = 1 + Math.floor(random() * 4);
  let start = 0;
  return Array.from({ length: repeats }, () => theme).flat().map(({ fromHertz, toHertz, seconds }) => {
    const drift = 0.97 + random() * 0.06;
    const note = { start, seconds, fromHertz: fromHertz * drift, toHertz: toHertz * drift, strength: 0.5 + random() * 0.5 };
    start += seconds + 0.03 + random() * 0.1;
    return note;
  });
}

function noise(seconds: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(seconds * SAMPLE_RATE);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return samples;
}

/** Adds a sound that may run past the end of the loop, where it carries on at the start. */
function addTo(loop: Float32Array, startSeconds: number, seconds: number, sampleAt: (time: number) => number): void {
  const first = Math.floor(startSeconds * SAMPLE_RATE);
  const length = Math.floor(seconds * SAMPLE_RATE);
  for (let index = 0; index < length; index++) loop[(first + index) % loop.length]! += sampleAt(index / SAMPLE_RATE);
}

/** Drops on the helmet and the road: many faint ones and a few heavy ones. */
export function dropsLoop(seconds: number, random: Random = Math.random): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  for (let drop = 0; drop < seconds * 55; drop++) {
    const strength = 0.08 + 0.6 * random() ** 5;
    const hertz = 700 + 2400 * random() * (1 - strength * 0.7);
    const decay = 0.003 + 0.007 * random();
    addTo(loop, random() * seconds, decay * 7, (time) =>
      Math.sin(2 * Math.PI * hertz * time * (1 + time * 9)) * Math.exp(-time / decay) * strength);
  }
  return loop.map((sample) => Math.tanh(sample));
}

/** An insect calls in bursts of short pulses, with uneven rests. */
export function insectLoop(seconds: number, hertz: number, pulses: number, random: Random = Math.random): Float32Array<ArrayBuffer> {
  const loop = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const pulseSeconds = 0.016;
  const burstSeconds = pulses * pulseSeconds * 1.8;
  for (let start = 0; start + burstSeconds < seconds; start += burstSeconds * (1.6 + random() * 1.8) + 0.12) {
    const burstPitch = hertz * (0.985 + random() * 0.03);
    const strength = 0.55 + random() * 0.45;
    for (let pulse = 0; pulse < pulses; pulse++) {
      const swell = Math.sin((Math.PI * (pulse + 0.7)) / (pulses + 0.4));
      addTo(loop, start + pulse * pulseSeconds * 1.8, pulseSeconds, (time) =>
        Math.sin(2 * Math.PI * burstPitch * time) * Math.sin((Math.PI * time) / pulseSeconds) ** 2 * swell * strength);
    }
  }
  return loop;
}

function bufferOf(context: BaseAudioContext, ...channels: Float32Array<ArrayBuffer>[]): AudioBuffer {
  const buffer = context.createBuffer(channels.length, channels[0]!.length, SAMPLE_RATE);
  channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel));
  return buffer;
}

function playLoop(context: BaseAudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const source = new AudioBufferSourceNode(context, { buffer, loop: true });
  source.start();
  return source;
}

/** One tone for all its songs, so a song adds no nodes. */
class Bird {
  private readonly tone: OscillatorNode;
  private readonly volume: GainNode;
  private readonly panner: StereoPannerNode;
  private singsAt = 0;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, private readonly pitch: number) {
    this.tone = new OscillatorNode(context, { frequency: 3000 });
    this.volume = new GainNode(context, { gain: 0 });
    this.panner = new StereoPannerNode(context);
    this.tone.connect(this.volume).connect(this.panner).connect(destination);
    this.tone.start();
  }

  update(isQuiet: boolean): void {
    const now = this.context.currentTime;
    if (isQuiet) this.singsAt = now + 0.5 + Math.random() * 4;
    if (now < this.singsAt) return;
    this.panner.pan.setValueAtTime(Math.random() * 1.6 - 0.8, now);
    const loudness = 0.4 + Math.random() * 0.6;
    let end = now;
    for (const { start, seconds, fromHertz, toHertz, strength } of birdSong()) {
      const from = now + 0.02 + start;
      end = from + seconds;
      this.tone.frequency.setValueAtTime(fromHertz * this.pitch, from);
      this.tone.frequency.exponentialRampToValueAtTime(toHertz * this.pitch, end);
      this.volume.gain.setValueAtTime(0, from);
      this.volume.gain.linearRampToValueAtTime(strength * loudness, from + seconds * 0.3);
      this.volume.gain.linearRampToValueAtTime(0, end);
    }
    this.singsAt = end + 1.2 + Math.random() * 5;
  }
}

/** What a friend's phone says about their bike. */
export interface FriendBike {
  s: number;
  d: number;
  speed: number;
  /** Engine speed from 0 to 1. */
  engine: number;
}

class PassingBike {
  private readonly source: AudioBufferSourceNode;
  private readonly muffler: BiquadFilterNode;
  private readonly volume: GainNode;
  private readonly panner: StereoPannerNode;
  /** Keeps two of the same engine from sounding like one. */
  private readonly ownPitch: number;

  constructor(private readonly context: BaseAudioContext, destination: AudioNode, buffer: AudioBuffer, id: number, pan: number) {
    this.ownPitch = 0.94 + ((id * 0.37) % 1) * 0.12;
    this.source = playLoop(context, buffer);
    this.muffler = new BiquadFilterNode(context, { type: "lowpass", frequency: 900 });
    this.volume = new GainNode(context, { gain: 0 });
    this.panner = new StereoPannerNode(context, { pan });
    this.source.connect(this.muffler).connect(this.volume).connect(this.panner).connect(destination);
  }

  update({ engine, speed }: FriendBike, pan: number, closeness: number, level: number, pitch: number): void {
    const { idleRpm, limiterRpm } = BIKES.get(undefined).sound;
    // A friend who pauses or drops out keeps the last engine speed they sent.
    const rpm = idleRpm + (speed < 1 ? 0 : engine) * (limiterRpm - idleRpm);
    const now = this.context.currentTime;
    this.source.playbackRate.setTargetAtTime((rpm / FRIEND_RPM) * this.ownPitch * pitch, now, 0.08);
    this.muffler.frequency.setTargetAtTime(900 + closeness * 5000, now, 0.08);
    this.volume.gain.setTargetAtTime(level, now, 0.08);
    this.panner.pan.setTargetAtTime(pan, now, 0.05);
  }

  release(): void {
    this.volume.gain.setTargetAtTime(0, this.context.currentTime, RELEASE_SECONDS / 8);
    this.source.onended = () => this.panner.disconnect();
    this.source.stop(this.context.currentTime + RELEASE_SECONDS);
  }
}

export interface Surroundings {
  ride: Pick<RideState, "s" | "d" | "heading" | "speed" | "crashSecondsLeft">;
  road: Pick<Road, "route" | "at" | "toWorld">;
  /** By player id. */
  friends: ReadonlyMap<number, FriendBike>;
}

interface Layers {
  context: BaseAudioContext;
  volume: GainNode;
  windTone: BiquadFilterNode;
  wind: GainNode;
  rain: GainNode;
  nature: GainNode;
  birds: Bird[];
  friendLoop: AudioBuffer;
}

/** Everything the rider hears besides their own bike. */
export class Ambience {
  private layers: Layers | null = null;
  private readonly bikes = new Map<number, PassingBike>();
  /** How much friends sound together, so seven bikes are not seven times as loud. */
  private crowd = 0;

  update({ ride, road, friends }: Surroundings, isRiding: boolean): void {
    if (!output) return;
    this.layers ??= createLayers(output.context, output.master);
    const { context, volume, windTone, wind, rain, nature, birds } = this.layers;
    const now = context.currentTime;
    const { s, speed, crashSecondsLeft } = ride;
    const shelter = crashSecondsLeft > 0 ? WIND_NEAR_GROUND : 1;
    const gust = gustAt(now);
    const wetness = rainLevel(s, road.route.wetZone);
    const liveliness = natureLevel(speed, wetness);
    // Wind, rain and friends at once give way to each other, which keeps the full mix from clipping.
    const busyness = windLevel(speed) ** 2 + wetness ** 2 + Math.min(this.crowd, 1);
    volume.gain.setTargetAtTime(isRiding ? 1 / Math.max(busyness - 0.25, 1) : 0, now, 0.1);
    windTone.frequency.setTargetAtTime(windHertz(speed) * (0.6 + gust * 0.4), now, 0.2);
    wind.gain.setTargetAtTime(windLevel(speed) * gust * WIND_LEVEL * shelter, now, 0.15);
    rain.gain.setTargetAtTime(wetness, now, 0.15);
    nature.gain.setTargetAtTime(liveliness, now, 0.4);
    for (const bird of birds) bird.update(!isRiding || liveliness < 0.1);
    this.followFriends(this.layers, ride, road, friends);
  }

  private followFriends({ context, volume, friendLoop }: Layers, ride: Surroundings["ride"], road: Surroundings["road"], friends: Surroundings["friends"]): void {
    for (const [id, bike] of this.bikes) {
      if (friends.has(id)) continue;
      bike.release();
      this.bikes.delete(id);
    }
    const share = 1 / Math.sqrt(Math.max(this.crowd, 1));
    this.crowd = 0;
    if (friends.size === 0) return;

    const rider = road.toWorld(ride.s, ride.d);
    const facing = road.at(ride.s).heading + ride.heading;
    for (const [id, friend] of friends) {
      const place = road.toWorld(friend.s, friend.d);
      const [east, south] = [place.x - rider.x, place.z - rider.z];
      const ahead = east * Math.sin(facing) - south * Math.cos(facing);
      const side = east * Math.cos(facing) + south * Math.sin(facing);
      const distance = Math.hypot(ahead, side);
      let bike = this.bikes.get(id);
      if (distance > (bike ? RELEASE_DISTANCE : EARSHOT)) {
        bike?.release();
        this.bikes.delete(id);
        continue;
      }
      const pan = panOf(ahead, side);
      const closeness = closenessOf(distance);
      this.crowd += closeness ** 2;
      if (!bike) this.bikes.set(id, (bike = new PassingBike(context, volume, friendLoop, id, pan)));
      bike.update(friend, pan, closeness, closeness * share * FRIEND_LEVEL, passingPitch(ahead, distance, friend.speed - ride.speed));
    }
  }
}

function createLayers(context: BaseAudioContext, destination: AudioNode): Layers {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(destination);
  const silent = () => {
    const gain = new GainNode(context, { gain: 0 });
    gain.connect(volume);
    return gain;
  };
  const [wind, rain, nature] = [silent(), silent(), silent()];

  const air = playLoop(context, bufferOf(context, noise(NOISE_SECONDS), noise(NOISE_SECONDS)));
  const windTone = new BiquadFilterNode(context, { type: "bandpass", frequency: windHertz(0), Q: 0.6 });
  air.connect(windTone).connect(wind);

  air.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 2600, Q: 0.4 }))
    .connect(new GainNode(context, { gain: HISS_LEVEL })).connect(rain);
  const drops = dropsLoop(6);
  const middle = drops.length / 2;
  const otherEar = new Float32Array(drops.length);
  otherEar.set(drops.subarray(middle));
  otherEar.set(drops.subarray(0, middle), middle);
  playLoop(context, bufferOf(context, drops, otherEar))
    .connect(new GainNode(context, { gain: DROPS_LEVEL })).connect(rain);

  // Two lengths that rarely line up, so the pair takes minutes to repeat.
  for (const [seconds, hertz, pulses, pan] of [[4.7, 4300, 4, -0.6], [7.9, 5200, 26, 0.7]] as const) {
    playLoop(context, bufferOf(context, insectLoop(seconds, hertz, pulses)))
      .connect(new GainNode(context, { gain: INSECTS_LEVEL }))
      .connect(new StereoPannerNode(context, { pan })).connect(nature);
  }
  const songs = new GainNode(context, { gain: BIRDS_LEVEL });
  songs.connect(nature);
  const birds = [1, 1.25].map((pitch) => new Bird(context, songs, pitch));

  const friendLoop = bufferOf(context, engineLoop(BIKES.get(undefined).sound, FRIEND_RPM, true, SAMPLE_RATE));
  return { context, volume, windTone, wind, rain, nature, birds, friendLoop };
}

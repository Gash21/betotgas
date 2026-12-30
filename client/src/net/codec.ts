const RIDE_STATE_TYPE = 1;
const SNAPSHOT_TYPE = 2;
const RIDE_STATE_BYTES = 16;
const SNAPSHOT_HEADER_BYTES = 6;
export const MAX_PLAYERS = 8;

export const RideFlag = { brake: 1, horn: 2, crashed: 4, paused: 8, standing: 16 } as const;

const WHEELIE_SHIFT = 5;
const WHEELIE_LEVELS = 7;
const WHEELIE_FULL_RADIANS = 1.2;

export function wheelieFlags(radians: number): number {
  const level = Math.ceil((Math.min(Math.max(radians, 0), WHEELIE_FULL_RADIANS) / WHEELIE_FULL_RADIANS) * WHEELIE_LEVELS);
  return level << WHEELIE_SHIFT;
}

export function wheelieFromFlags(flags: number): number {
  return ((flags >> WHEELIE_SHIFT) / WHEELIE_LEVELS) * WHEELIE_FULL_RADIANS;
}

export interface NetworkRideState {
  flags: number;
  sequence: number;
  s: number;
  d: number;
  heading: number;
  speed: number;
  lean: number;
}

export interface PlayerState extends NetworkRideState {
  id: number;
}

const clampInteger = (value: number, low: number, high: number) =>
  Math.min(Math.max(Math.round(value), low), high);

export function encodeRideState(state: NetworkRideState): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(RIDE_STATE_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, RIDE_STATE_TYPE);
  view.setUint8(1, state.flags);
  view.setUint16(2, state.sequence & 0xffff, true);
  view.setUint32(4, clampInteger(state.s * 100, 0, 0xffffffff), true);
  view.setInt16(8, clampInteger(state.d * 100, -32768, 32767), true);
  view.setInt16(10, clampInteger(state.heading * 1000, -32768, 32767), true);
  view.setUint16(12, clampInteger(state.speed * 100, 0, 65535), true);
  view.setInt16(14, clampInteger(state.lean * 1000, -32768, 32767), true);
  return bytes;
}

export function decodeSnapshot(buffer: ArrayBuffer): PlayerState[] | null {
  if (buffer.byteLength < SNAPSHOT_HEADER_BYTES) return null;
  const view = new DataView(buffer);
  const count = view.getUint8(1);
  const isSnapshot = view.getUint8(0) === SNAPSHOT_TYPE;
  if (!isSnapshot || count > MAX_PLAYERS) return null;
  if (buffer.byteLength !== SNAPSHOT_HEADER_BYTES + count * RIDE_STATE_BYTES) return null;

  return Array.from({ length: count }, (_, index) => {
    const offset = SNAPSHOT_HEADER_BYTES + index * RIDE_STATE_BYTES;
    return {
      id: view.getUint8(offset),
      flags: view.getUint8(offset + 1),
      sequence: view.getUint16(offset + 2, true),
      s: view.getUint32(offset + 4, true) / 100,
      d: view.getInt16(offset + 8, true) / 100,
      heading: view.getInt16(offset + 10, true) / 1000,
      speed: view.getUint16(offset + 12, true) / 100,
      lean: view.getInt16(offset + 14, true) / 1000,
    };
  });
}

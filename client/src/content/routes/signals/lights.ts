/*
 * Where the traffic lights of each route stand, and what they show. The time comes from the clock of the device, so
 * the same moment gives the same light to every rider and to whatever else reads it.
 */

export type Light = "green" | "yellow" | "red";

/** Metres along the route of the middle of each signalled junction or crossing, from OpenStreetMap. */
export const SIGNALS: Readonly<Record<string, readonly number[]>> = {
  // Jalan Indragiri and Jalan Hasanuddin, Jalan Jendral Ahmad Yani, and the crossing before the Alun-Alun.
  batu: [5519, 7072, 8152],
};

/** Seconds of each light, in the order in which they show. */
const PHASES: readonly (readonly [Light, number])[] = [["green", 12], ["yellow", 3], ["red", 15]];
export const SIGNAL_CYCLE = PHASES.reduce((sum, [, seconds]) => sum + seconds, 0);

/** What the lights along the road show `seconds` after 1 January 1970. */
export function lightAt(seconds: number): Light {
  let left = seconds % SIGNAL_CYCLE;
  for (const [light, length] of PHASES) {
    if (left < length) return light;
    left -= length;
  }
  return "red";
}

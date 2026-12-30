/** Further than this, full steer to one side is out of reach. */
const FURTHEST_DEGREES = 45;

/** Whole degrees as text, because a setting keeps one of a list. The first is the default. */
export const STRAIGHT_POSITIONS: [string, ...string[]] = ["0"];
for (let degrees = 1; degrees <= FURTHEST_DEGREES; degrees++) STRAIGHT_POSITIONS.push(String(degrees), String(-degrees));

export function nearestStraight(tilt: number): string {
  const degrees = Math.round(Math.min(Math.max(tilt, -FURTHEST_DEGREES), FURTHEST_DEGREES));
  return String(degrees);
}

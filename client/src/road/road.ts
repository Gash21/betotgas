export const LANE_CENTER = -1.6;
export const TARMAC_HALF_WIDTH = 3.2;
export const BARRIER_OFFSET = 4.6;
export const FINISH_MARGIN = 25;

const CURVE_BLEND = 14;
const START_HEIGHT = 60;
const SPEED_BUMP_HALF_LENGTH = 0.6;
const SPEED_BUMP_HEIGHT = 0.06;
const WET_GRIP = 0.68;
const VERGE_GRIP = 0.6;

/** [length, radius], where a positive radius bends right and 0 is straight. */
const SEGMENTS: readonly (readonly [number, number])[] = [
  [80, 0], [60, 90], [30, 0], [70, -70], [50, 0], [60, 55], [30, 0],
  [65, -48], [40, 0], [90, 130], [60, 0], [70, -60], [25, 0], [60, 50],
  [80, 0], [80, -110], [50, 0], [70, 75], [30, 0], [100, 0],
];

export const SPEED_BUMPS: readonly number[] = [335, 905];
export const WET_ZONE = { start: 690, end: 830 } as const;

export interface RoadPoint {
  x: number;
  y: number;
  z: number;
  /** Radians, 0 faces -Z and grows to the right. */
  heading: number;
  /** 1 / radius, positive to the right. */
  curvature: number;
  /** Rise over run. */
  grade: number;
}

export interface Road {
  length: number;
  at(s: number): RoadPoint;
  toWorld(s: number, d: number): { x: number; y: number; z: number };
  bumpHeight(s: number): number;
  gripAt(s: number, d: number): number;
}

function smoothCurvature(raw: Float64Array): Float64Array {
  const smoothed = new Float64Array(raw.length);
  for (let index = 0; index < raw.length; index++) {
    let sum = 0;
    let weightSum = 0;
    for (let shift = -CURVE_BLEND; shift <= CURVE_BLEND; shift++) {
      const weight = 1 + Math.cos((Math.PI * shift) / (CURVE_BLEND + 1));
      sum += weight * (raw[index + shift] ?? 0);
      weightSum += weight;
    }
    smoothed[index] = sum / weightSum;
  }
  return smoothed;
}

export function createRoad(): Road {
  const length = SEGMENTS.reduce((sum, [segmentLength]) => sum + segmentLength, 0);
  const rawCurvature = new Float64Array(length + 1);
  let segmentStart = 0;
  for (const [segmentLength, radius] of SEGMENTS) {
    rawCurvature.fill(radius ? 1 / radius : 0, segmentStart, segmentStart + segmentLength);
    segmentStart += segmentLength;
  }

  const curvature = smoothCurvature(rawCurvature);
  const heading = new Float64Array(length + 1);
  const x = new Float64Array(length + 1);
  const y = new Float64Array(length + 1);
  const z = new Float64Array(length + 1);
  const grade = new Float64Array(length + 1);
  y[0] = START_HEIGHT;
  for (let s = 0; s <= length; s++) {
    grade[s] = -0.035 + 0.035 * Math.sin(s / 47) + 0.015 * Math.sin(s / 19);
    if (s === 0) continue;
    heading[s] = heading[s - 1]! + (curvature[s]! + curvature[s - 1]!) / 2;
    const middle = (heading[s]! + heading[s - 1]!) / 2;
    x[s] = x[s - 1]! + Math.sin(middle);
    z[s] = z[s - 1]! - Math.cos(middle);
    y[s] = y[s - 1]! + (grade[s]! + grade[s - 1]!) / 2;
  }

  const interpolate = (values: Float64Array, s: number): number => {
    const clamped = Math.min(Math.max(s, 0), length - 1e-6);
    const index = Math.floor(clamped);
    return values[index]! + (values[index + 1]! - values[index]!) * (clamped - index);
  };

  const at = (s: number): RoadPoint => ({
    x: interpolate(x, s),
    y: interpolate(y, s),
    z: interpolate(z, s),
    heading: interpolate(heading, s),
    curvature: interpolate(curvature, s),
    grade: interpolate(grade, s),
  });

  return {
    length,
    at,
    toWorld(s, d) {
      const point = at(s);
      return {
        x: point.x + Math.cos(point.heading) * d,
        y: point.y,
        z: point.z + Math.sin(point.heading) * d,
      };
    },
    bumpHeight(s) {
      for (const center of SPEED_BUMPS) {
        const distance = Math.abs(s - center);
        if (distance < SPEED_BUMP_HALF_LENGTH) {
          return (SPEED_BUMP_HEIGHT * (1 + Math.cos((Math.PI * distance) / SPEED_BUMP_HALF_LENGTH))) / 2;
        }
      }
      return 0;
    },
    gripAt(s, d) {
      if (Math.abs(d) > TARMAC_HALF_WIDTH) return VERGE_GRIP;
      return s > WET_ZONE.start && s < WET_ZONE.end ? WET_GRIP : 1;
    },
  };
}

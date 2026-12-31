import { Color, Vector3 } from "three";
import type { RouteSpec } from "../sim/road/route";

/** The colours and the sun of a time of day. */
export interface Air {
  haze: Color;
  mist: Color;
  zenith: Color;
  /** Towards the sun. */
  sunDirection: Vector3;
  sunlight: Color;
  sunStrength: number;
  glow: Color;
  glowStrength: number;
  /** Higher keeps the glow closer to the sun. */
  glowSharpness: number;
  fromSky: Color;
  fromGround: Color;
  skylight: number;
  thinCloud: Color;
  thickCloud: Color;
  /** From the farthest row of mountains to the nearest. */
  ridges: readonly [number, number, number];
  /** How high those rows stand, where 1 is the height for the dusk. */
  ridgeHeight: number;
  mountain: Color;
}

/** Mixed in the light the shaders work in, so these are not hex colours. */
const linear = (red: number, green: number, blue: number) => new Color().setRGB(red, green, blue);

const DUSK: Air = {
  haze: new Color(0xdcbd92),
  mist: new Color(0xc6cac8),
  zenith: new Color(0x6f95b5),
  sunDirection: new Vector3(-0.22, 0.3, -1).normalize(),
  sunlight: new Color(0xffcb80),
  sunStrength: 3.2,
  glow: new Color(0xffb565),
  glowStrength: 0.45,
  glowSharpness: 8,
  fromSky: new Color(0xe9dfcf),
  fromGround: new Color(0x5d5a3c),
  skylight: 2.3,
  thinCloud: linear(1, 0.78, 0.52),
  thickCloud: linear(0.36, 0.33, 0.35),
  ridges: [0xb3a596, 0x9c9080, 0x837b69],
  ridgeHeight: 1,
  mountain: new Color(0xa89b8d),
};

const MORNING: Air = {
  haze: new Color(0xc9d3d8),
  mist: new Color(0xcfd8dc),
  zenith: new Color(0x5a8cc0),
  sunDirection: new Vector3(0.95, 0.3, -0.3).normalize(),
  sunlight: new Color(0xffc98c),
  sunStrength: 3.9,
  glow: new Color(0xffa566),
  glowStrength: 0.62,
  glowSharpness: 3.5,
  fromSky: new Color(0xd9e4ee),
  fromGround: new Color(0x4d5a45),
  skylight: 1.9,
  thinCloud: linear(1, 0.86, 0.76),
  thickCloud: linear(0.5, 0.54, 0.62),
  ridges: [0xa3b6c4, 0x829bac, 0x627d8c],
  ridgeHeight: 0.6,
  mountain: new Color(0x7f98ad),
};

export const AIRS: Record<NonNullable<RouteSpec["air"]>, Air> = { dusk: DUSK, morning: MORNING };

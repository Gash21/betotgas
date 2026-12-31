import { MathUtils } from "three";
import type { Road } from "../sim/road/road";

/** Metres between the level land and the ground around it. */
const EDGE_WIDTH = 10;
/** The garden of a building with this radius starts to end after the first distance, and is gone after the second. */
const GARDEN_REACH = [30, 68] as const;
const GARDEN_REACH_RADIUS = 28;
const SMALLEST_GARDEN = 0.5;

export interface BuildingLand {
  /** From 0 outside to 1 on the level land. */
  shareAt(x: number, z: number): number;
  /** From 0 to 1 in the open garden, where no hill may hide the building from the road. */
  gardenAt(x: number, z: number): number;
  /** Bends a height towards the level land. */
  level(x: number, z: number, height: number): number;
}

const lands = new WeakMap<Road, BuildingLand>();

/** The level land under the large buildings of a route. */
export function buildingLand(road: Road): BuildingLand {
  const known = lands.get(road);
  if (known) return known;
  const sites = (road.route.buildings ?? []).map(({ s, d, height, radius }) => {
    const { x, y, z } = road.toWorld(s, d);
    const size = MathUtils.clamp(radius / GARDEN_REACH_RADIUS, SMALLEST_GARDEN, 1);
    return { x, z, y: y + height, radius, garden: GARDEN_REACH.map((distance) => distance * size) as [number, number] };
  });
  const outside = (site: (typeof sites)[number], x: number, z: number) => Math.hypot(x - site.x, z - site.z) - site.radius;
  const shareOf = (site: (typeof sites)[number], x: number, z: number) =>
    1 - MathUtils.smoothstep(outside(site, x, z), 0, EDGE_WIDTH);
  const land: BuildingLand = {
    gardenAt: (x, z) => sites.reduce(
      (share, site) => Math.max(share, 1 - MathUtils.smoothstep(outside(site, x, z), ...site.garden)), 0,
    ),
    shareAt: (x, z) => sites.reduce((share, site) => Math.max(share, shareOf(site, x, z)), 0),
    level: (x, z, height) => sites.reduce((y, site) => MathUtils.lerp(y, site.y, shareOf(site, x, z)), height),
  };
  lands.set(road, land);
  return land;
}

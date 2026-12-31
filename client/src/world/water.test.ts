import { expect, describe, it } from "vitest";
import { ROUTES } from "../content/catalog";
import { createRoad } from "../sim/road/road";
import { waterLand } from "./water-land";

describe.each(ROUTES.all.filter((route) => route.water))("the water of $id", (route) => {
  const road = createRoad(route);
  const water = waterLand(road)!;

  it("stays clear of every part of the road and its banks", () => {
    for (let s = road.start; s < road.end; s += 5) {
      for (const d of [-25, -6, 0, 6, 25]) {
        const { x, z } = road.toWorld(s, d);
        expect(water.outside(x, z), `s ${s}, d ${d}`).toBeGreaterThan(0);
      }
    }
  });

  it("lies below the road", () => {
    for (let s = 0; s < road.length; s += 25) expect(road.at(s).y, `s ${s}`).toBeGreaterThan(water.level + 2);
  });

  it("is close beside the road along the dam", () => {
    const { start, end, side } = route.water!.dam!;
    for (let s = start + 100; s < Math.min(end, road.length); s += 25) {
      const { x, z } = road.toWorld(s, side * 40);
      expect(water.outside(x, z), `s ${s}`).toBeLessThan(60);
    }
  });
});

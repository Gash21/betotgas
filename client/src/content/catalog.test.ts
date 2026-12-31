import { expect, test } from "vitest";
import type { Stop } from "../sim/road/route";
import { BIKES, OUTFITS, ROUTES } from "./catalog";
import { STALLS } from "./stalls";
import { WARDROBE } from "./wardrobe";

test("every id can be sent to the server and is used once", () => {
  for (const { all } of [BIKES, ROUTES, OUTFITS]) {
    expect(all.length).toBeGreaterThan(0);
    for (const { id } of all) expect(id).toMatch(/^[a-z0-9-]{1,24}$/);
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
  }
});

test("an unknown id falls back to the first entry", () => {
  expect(BIKES.get("from-the-future").id).toBe("matic");
  expect(ROUTES.get(undefined)).toBe(ROUTES.all[0]);
});

test("every outfit is made of clothes that exist", () => {
  for (const { id, jacket, helmet, gloves, hair } of OUTFITS.all) {
    if (hair) expect([...WARDROBE.hair.keys()], id).toContain(hair);
    expect([...WARDROBE.jacket.keys()], id).toContain(jacket);
    expect([...WARDROBE.helmet.keys()], id).toContain(helmet);
    expect([...WARDROBE.gloves.keys()], id).toContain(gloves);
  }
});

test("a route keeps its features on the road", () => {
  for (const { segments, speedBumps, wetZone, stops, landmarks = [] } of ROUTES.all) {
    const length = segments.reduce((sum, [segmentLength]) => sum + segmentLength, 0);
    const named = landmarks.map((landmark) => landmark.s);
    expect(named).toEqual([...named].sort((a, b) => a - b));
    for (const s of [...speedBumps, wetZone.start, wetZone.end, ...stops.map((stop) => stop.s), ...named]) {
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(length);
    }
  }
});

test("every stall of a route has a model", () => {
  for (const { id, stops } of ROUTES.all) {
    for (const { stall } of stops as readonly Stop[]) if (stall) expect([...STALLS.keys()], id).toContain(stall);
  }
});

test("every bike has gears in order", () => {
  for (const { tuning } of BIKES.all) expect([...tuning.gearSpeeds].sort((a, b) => a - b)).toEqual(tuning.gearSpeeds);
});

test("every number plate faces up, towards the camera behind the bike", () => {
  for (const { id, fit } of BIKES.all) expect(fit.plate.tilt, id).toBeLessThan(0);
});

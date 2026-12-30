import type { Object3D } from "three";
import { expect, test, vi } from "vitest";
import { BIKES } from "./catalog";
import { Looks, type Look } from "./looks";

const look = (bike: string, helmet = "racing"): Look => ({ bike, outfit: "touring", body: "male", helmet, build: "" });

/** Files arrive only when the test says so. */
function startLooks() {
  const files = new Map<string, { report(share: number): void; arrive(): void; fail(): void }>();
  const load = vi.fn((url: string, report: (share: number) => void) => new Promise<Object3D>((resolve, reject) => {
    files.set(url, { report, arrive: () => resolve({} as Object3D), fail: () => reject(new Error("offline")) });
  }));
  const arriveAll = () => files.forEach((file) => file.arrive());
  return { looks: new Looks(load), files, load, arriveAll };
}

test("only the bike and clothes of the rider are downloaded, each file once", async () => {
  const { looks, load, arriveAll } = startLooks();
  const both = [looks.add(look("matic")), looks.add(look("matic"))];
  const urls = load.mock.calls.map(([url]) => url);
  expect(new Set(urls).size).toBe(urls.length);
  expect(urls).toContain(BIKES.get("matic").near);
  expect(urls).not.toContain(BIKES.get("adventure").near);
  expect(looks.has(look("matic"))).toBe(false);

  arriveAll();
  await Promise.all(both);
  expect(looks.has(look("matic"))).toBe(true);
  expect(looks.has(look("matic", "classic"))).toBe(false);
  expect(looks.has(look("adventure"))).toBe(false);

  await looks.add(look("matic"));
  expect(load).toHaveBeenCalledTimes(urls.length);
});

test("a bike from a newer version counts as the first bike, which is what is shown", async () => {
  const { looks, arriveAll } = startLooks();
  const added = looks.add(look("from-the-future"));
  arriveAll();
  await added;
  expect(looks.has(look("from-the-future"))).toBe(true);
  expect(looks.has(look("matic"))).toBe(true);
});

test("progress grows to all of it, and the detailed bike is most of it", async () => {
  const { looks, files, arriveAll } = startLooks();
  const shares: number[] = [];
  const added = looks.add(look("adventure"), (share) => shares.push(share));
  files.get(BIKES.get("adventure").near)!.report(0.5);
  expect(shares.at(-1)).toBeGreaterThan(0.3);
  arriveAll();
  await added;
  expect(shares).toEqual([...shares].sort((a, b) => a - b));
  expect(looks.shareOf([look("adventure")])).toBe(1);
  expect(looks.shareOf([look("adventure"), look("matic")])).toBeLessThan(0.7);
});

test("the parked bikes are of every kind, without the detailed models", async () => {
  const { looks, load, arriveAll } = startLooks();
  const parked = looks.loadParkedBikes();
  arriveAll();
  expect(await parked).toHaveLength(BIKES.all.length);
  expect(load.mock.calls.map(([url]) => url)).toEqual(BIKES.all.map(({ far }) => far));
  expect(looks.has(look("matic"))).toBe(false);
});

test("a file that did not arrive is tried again", async () => {
  const { looks, files, arriveAll } = startLooks();
  const first = looks.add(look("matic"));
  files.get(BIKES.get("matic").near)!.fail();
  await expect(first).rejects.toThrow("offline");
  expect(looks.has(look("matic"))).toBe(false);

  const second = looks.add(look("matic"));
  arriveAll();
  await second;
  expect(looks.has(look("matic"))).toBe(true);
});

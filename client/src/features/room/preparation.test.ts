import { afterEach, expect, test, vi } from "vitest";
import type { Look, Looks } from "../../content/looks";
import { Preparation } from "./preparation";

const look = (bike: string): Look => ({ bike, outfit: "touring", body: "", helmet: "", build: "" });

afterEach(() => vi.useRealTimers());

function startPreparation() {
  const here = new Set<string>();
  let isOnline = true;
  const looks = {
    has: ({ bike }: Look) => here.has(bike),
    shareOf: (riders: readonly Look[]) => riders.filter(({ bike }) => here.has(bike)).length / riders.length,
    add: vi.fn(async ({ bike }: Look) => {
      await Promise.resolve();
      if (!isOnline) throw new Error("offline");
      here.add(bike);
    }),
  };
  const onChange = vi.fn();
  const preparation = new Preparation(looks as unknown as Looks, onChange);
  return { preparation, looks, onChange, setOnline: (value: boolean) => (isOnline = value) };
}

test("it is ready when everyone's bike is here", async () => {
  const { preparation, onChange } = startPreparation();
  preparation.prepare([look("matic"), look("adventure")]);
  expect(preparation.isReady).toBe(false);
  expect(preparation.share).toBeLessThan(1);
  await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
  expect(preparation.isReady).toBe(true);
  expect(preparation.share).toBe(1);
});

test("a bike that does not load holds nobody back, and is tried again", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { preparation, looks, setOnline } = startPreparation();
  setOnline(false);
  preparation.prepare([look("adventure")]);
  await vi.advanceTimersByTimeAsync(0);
  expect(preparation.isReady).toBe(true);
  expect(preparation.hasFailed(look("adventure"))).toBe(true);

  setOnline(true);
  await vi.advanceTimersByTimeAsync(3000);
  expect(looks.add).toHaveBeenCalledTimes(2);
  expect(preparation.hasFailed(look("adventure"))).toBe(false);
});

test("an empty room asks for nothing more", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { preparation, looks, setOnline } = startPreparation();
  setOnline(false);
  preparation.prepare([look("adventure")]);
  await vi.advanceTimersByTimeAsync(0);
  preparation.prepare([]);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(looks.add).toHaveBeenCalledTimes(1);
});

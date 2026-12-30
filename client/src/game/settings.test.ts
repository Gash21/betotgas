import { beforeEach, expect, test, vi } from "vitest";
import { defineSetting } from "./settings";

let saved: Record<string, string>;

beforeEach(() => {
  saved = {};
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => (saved[key] = value),
  });
});

test("a choice is saved beside the others and reported", () => {
  const camera = defineSetting("camera-a", ["behind", "cockpit"]);
  const seen: string[] = [];
  camera.watch((value) => seen.push(value));
  camera.set("cockpit");
  defineSetting("sound-a", ["on", "off"]).set("off");
  expect(seen).toEqual(["behind", "cockpit"]);
  expect(JSON.parse(saved["betotgas-settings"]!)).toEqual({ "camera-a": "cockpit", "sound-a": "off" });
});

test("a saved choice returns, and one that no longer exists does not", () => {
  saved["betotgas-settings"] = JSON.stringify({ "camera-b": "cockpit", "camera-c": "moon" });
  expect(defineSetting("camera-b", ["behind", "cockpit"]).value).toBe("cockpit");
  expect(defineSetting("camera-c", ["behind", "cockpit"]).value).toBe("behind");
});

test("damaged storage gives the default", () => {
  for (const [index, text] of ["not json", "null", "7"].entries()) {
    saved["betotgas-settings"] = text;
    expect(defineSetting(`damaged-${index}`, ["on", "off"]).value).toBe("on");
  }
});

test("two features cannot share a name", () => {
  defineSetting("taken", ["on", "off"]);
  expect(() => defineSetting("taken", ["on", "off"])).toThrow();
});

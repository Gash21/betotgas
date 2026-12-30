import { expect, test, vi } from "vitest";
import { ROUTES } from "../../content/catalog";
import { checkRoute, rejoinAfterLoading, takeRejoin } from "./room-route";

const open = ROUTES.get("bukit-kopi");

test("a rider follows the route of the room they join", () => {
  expect(checkRoute("bukit-kopi", open, false)).toBe("same");
  expect(checkRoute("puncak", open, false)).toBe("follow");
});

test("a ride is not replaced when the room comes back on another route", () => {
  expect(checkRoute("puncak", open, true)).toBe("moved");
});

test("a route this version does not have is never followed", () => {
  expect(checkRoute("kelok-900", open, false)).toBe("unknown");
  expect(checkRoute("kelok-900", open, true)).toBe("unknown");
});

test("a room is joined again only once", () => {
  const saved = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  rejoinAfterLoading("ABC234");
  expect([takeRejoin(), takeRejoin()]).toEqual(["ABC234", null]);
});

import { beforeEach, expect, test, vi } from "vitest";

let saved: Record<string, string>;
let page: URL & { reload(): void };
let reloads: number;

/** Opens the page as a browser does: the address changes, and every module starts again. */
async function open(address: string) {
  page = Object.assign(new URL(address, "https://game.test"), { reload: () => void reloads++ });
  vi.stubGlobal("location", page);
  vi.stubGlobal("history", { replaceState: (_state: unknown, _title: string, next: URL) => (page.href = next.href) });
  vi.resetModules();
  return import("./chosen-route");
}

beforeEach(() => {
  saved = {};
  reloads = 0;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => (saved[key] = value),
  });
});

test("the first ride is on the first route", async () => {
  const { chosenRoute } = await open("/");
  expect(chosenRoute().id).toBe("bukit-kopi");
});

test("a chosen route opens now and the next time", async () => {
  const { chooseRoute } = await open("/?route=bukit-kopi&with=traffic#ABC234");
  chooseRoute("puncak");
  expect([reloads, page.search, page.hash]).toEqual([1, "?with=traffic", "#ABC234"]);
  expect((await open(page.href)).chosenRoute().id).toBe("puncak");
  expect((await open("/")).chosenRoute().id).toBe("puncak");
});

test("a route visited with a room does not replace the rider's own choice", async () => {
  const { visitRoute } = await open("/#ABC234");
  visitRoute("puncak");
  expect([reloads, page.search, page.hash]).toEqual([1, "?route=puncak", "#ABC234"]);
  expect((await open(page.href)).chosenRoute().id).toBe("puncak");
  expect((await open("/")).chosenRoute().id).toBe("bukit-kopi");
});

test("the open route is not loaded again", async () => {
  const { chooseRoute, visitRoute } = await open("/?route=puncak");
  visitRoute("puncak");
  chooseRoute("puncak");
  expect(reloads).toBe(0);
  expect((await open("/")).chosenRoute().id).toBe("puncak");
});

test("an unknown route in the address opens the rider's own choice", async () => {
  saved["betotgas-settings"] = JSON.stringify({ route: "puncak" });
  expect((await open("/?route=nowhere")).chosenRoute().id).toBe("puncak");
});

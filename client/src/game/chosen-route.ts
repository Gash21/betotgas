import { ROUTES } from "../content/catalog";
import type { RouteSpec } from "../sim/road/route";
import { defineSetting } from "./settings";

const lastChosen = defineSetting("route", ROUTES.all.map(({ id }) => id) as [string, ...string[]]);

/** The route named in the address, or the last one the rider chose. */
export function chosenRoute(): RouteSpec {
  const named = new URLSearchParams(location.search).get("route");
  return ROUTES.all.find(({ id }) => id === named) ?? ROUTES.get(lastChosen.value);
}

/** Loads the page again on this route and remembers it. The room code in the address stays. */
export function chooseRoute(id: string): void {
  const isOpen = chosenRoute().id === id;
  lastChosen.set(id);
  if (!isOpen) reopen(null);
}

/** Loads the page again on this route without changing the rider's own choice, to follow a room. */
export function visitRoute(id: string): void {
  if (chosenRoute().id !== id) reopen(id);
}

// The road, the land and the plants are built once, so a new page is what changes them.
function reopen(namedRoute: string | null): void {
  const address = new URL(location.href);
  if (namedRoute) address.searchParams.set("route", namedRoute);
  else address.searchParams.delete("route");
  history.replaceState(null, "", address);
  location.reload();
}

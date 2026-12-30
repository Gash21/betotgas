import { ROUTES } from "../../content/catalog";
import { createRouteMap, distanceText } from "../../game/route-map";
import { build, find } from "../../game/shell";
import { createRoad } from "../../sim/road/road";
import type { RouteSpec } from "../../sim/road/route";
import type { Choices } from "./choices";

const SIZE = 100;
const MARGIN = 8;

export function routeShape(id: string): HTMLElement {
  const { path } = createRouteMap(createRoad(ROUTES.get(id)), SIZE, MARGIN);
  return build(`<svg class="route-shape" viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true"><path d="${path}"/></svg>`);
}

/** The length of the open route, the places on it and who to credit for its shape. */
export function createRouteNote(route: RouteSpec, metres: number): Choices {
  const element = build(`<div id="route-note"><b></b><p></p><small></small></div>`);
  find(element, "b").textContent = distanceText(metres);
  find(element, "p").textContent = (route.landmarks ?? []).map(({ name }) => name).join(", ");
  find(element, "small").textContent = route.credit ?? "";
  return { element, refresh: () => undefined };
}

import { ROUTES } from "../content/catalog";
import type { RouteSpec } from "../sim/road/route";

/** The route named in the address, or the first one. */
export const chosenRoute = (): RouteSpec => ROUTES.get(new URLSearchParams(location.search).get("route") ?? undefined);

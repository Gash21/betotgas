import type { BikeTuning } from "../sim/ride/tuning";
import type { RouteSpec } from "../sim/road/route";

/** Ids are lowercase letters, digits and dashes, at most 24, because other phones receive them. */
export interface BikeSpec {
  id: string;
  name: string;
  /** Addresses of the detailed model and the one for a distance. */
  near: string;
  far: string;
  tuning: BikeTuning;
}

export interface OutfitSpec {
  id: string;
  name: string;
  /** Replaces the colour of a rider material, by its name in the model. */
  colors: Partial<Record<"jacket" | "helmet" | "visor" | "denim" | "dark", string>>;
}

export interface Catalog<Spec> {
  all: readonly Spec[];
  /** Falls back to the first entry, since a friend may own something this version does not know. */
  get(id: string | undefined): Spec;
}

function catalogOf<Spec extends { id: string }>(files: Record<string, { default: Spec }>, firstId: string): Catalog<Spec> {
  const all = Object.values(files).map((file) => file.default).sort((a, b) => Number(b.id === firstId) - Number(a.id === firstId));
  return { all, get: (id) => all.find((spec) => spec.id === id) ?? all[0]! };
}

/** Every file in these folders is found by itself, so adding one needs no other change. */
export const BIKES = catalogOf<BikeSpec>(import.meta.glob("./bikes/*.ts", { eager: true }), "matic");
export const ROUTES = catalogOf<RouteSpec>(import.meta.glob("./routes/*.ts", { eager: true }), "bukit-kopi");
export const OUTFITS = catalogOf<OutfitSpec>(import.meta.glob("./outfits/*.ts", { eager: true }), "touring");

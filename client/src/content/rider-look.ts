import { buildOf } from "./builds";
import { OUTFITS, type OutfitSpec } from "./catalog";
import type { RiderProfile } from "./rider-profile";
import { WARDROBE } from "./wardrobe";

export interface Choice {
  id: string;
  name: string;
}

export interface WornOutfit extends OutfitSpec {
  /** The typical one when it is missing. */
  build?: string;
}

export const BODIES: readonly (Choice & { id: OutfitSpec["body"] })[] = [
  { id: "male", name: "Cowok" },
  { id: "female", name: "Cewek" },
];

const HELMET_NAMES: Record<string, string> = { racing: "Full face", half: "Half face", classic: "Retro", adventure: "Adventure" };
export const HELMETS: readonly Choice[] = [...WARDROBE.helmet.keys()].map((id) => ({ id, name: HELMET_NAMES[id] ?? id }));

const LONG_HAIR = "kuncir";

/** The outfit with the rider's own choices put on. Friends may send ids that this version does not know. */
export function dressedAs(look: Pick<RiderProfile, "outfit" | "body" | "helmet" | "build">): WornOutfit {
  const outfit = OUTFITS.get(look.outfit);
  const body = BODIES.find(({ id }) => id === look.body)?.id ?? outfit.body;
  const helmet = HELMETS.find(({ id }) => id === look.helmet)?.id ?? outfit.helmet;
  const { hair, ...clothes } = outfit;
  return { ...clothes, body, helmet, build: buildOf(look.build).id, ...(body === "female" && { hair: hair ?? LONG_HAIR }) };
}

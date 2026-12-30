import { BIKES, OUTFITS } from "../content/catalog";
import type { RiderProfile } from "../content/rider-profile";

export const BIKE_COLORS = ["#d8342b", "#f2a413", "#2f7d4f", "#2a62b8", "#e9e4d6", "#33363b"];
const STORAGE_KEY = "betotgas-profile";

export function loadProfile(): RiderProfile {
  try {
    const { name, color, bike, outfit, plate } = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      name: String(name ?? ""),
      color: BIKE_COLORS.includes(color) ? color : BIKE_COLORS[0]!,
      bike: BIKES.get(bike).id,
      outfit: OUTFITS.get(outfit).id,
      plate: String(plate ?? ""),
    };
  } catch {
    return { name: "", color: BIKE_COLORS[0]!, bike: BIKES.get(undefined).id, outfit: OUTFITS.get(undefined).id, plate: "" };
  }
}

export function saveProfile(profile: RiderProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing can refuse storage, and the game works without it.
  }
}

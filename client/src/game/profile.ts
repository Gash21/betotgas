export const BIKE_COLORS = ["#d8342b", "#f2a413", "#2f7d4f", "#2a62b8", "#e9e4d6", "#33363b"];
const STORAGE_KEY = "betotgas-profile";

export interface Profile {
  name: string;
  color: string;
}

export function loadProfile(): Profile {
  try {
    const { name, color } = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return { name: String(name ?? ""), color: BIKE_COLORS.includes(color) ? color : BIKE_COLORS[0]! };
  } catch {
    return { name: "", color: BIKE_COLORS[0]! };
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing can refuse storage, and the game works without it.
  }
}

const files = import.meta.glob<string>("./models/lapak_*.glb", { eager: true, query: "?url", import: "default" });

/** Addresses of the stalls that can stand in for a warung, by file name. A route loads only its own. */
export const STALLS: ReadonlyMap<string, string> =
  new Map(Object.entries(files).map(([path, url]) => [path.slice("./models/".length, -".glb".length), url]));

export type PieceSlot = "jacket" | "helmet" | "gloves" | "hair";

const PIECE_NAME = /_([a-z0-9-]+)\.glb$/;

const byName = (files: Record<string, string>): ReadonlyMap<string, string> =>
  new Map(Object.entries(files).map(([path, url]) => [PIECE_NAME.exec(path)![1]!, url]));

/** Addresses of the clothes an outfit can combine. Every file is found by its name, such as `jaket_touring.glb`. */
export const WARDROBE: Record<PieceSlot, ReadonlyMap<string, string>> = {
  jacket: byName(import.meta.glob<string>("./models/jaket_*.glb", { eager: true, query: "?url", import: "default" })),
  helmet: byName(import.meta.glob<string>("./models/helm_*.glb", { eager: true, query: "?url", import: "default" })),
  gloves: byName(import.meta.glob<string>("./models/sarung_*.glb", { eager: true, query: "?url", import: "default" })),
  hair: byName(import.meta.glob<string>("./models/rambut_*.glb", { eager: true, query: "?url", import: "default" })),
};

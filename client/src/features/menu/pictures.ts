export type PictureKind = "bike" | "helmet" | "outfit" | "body" | "build";

const files = import.meta.glob<string>("./pictures/*.webp", { eager: true, query: "?url", import: "default" });

/** Address of the drawing of a choice. `npm run menu-pictures` makes them from the models. */
export const pictureOf = (kind: PictureKind, id: string): string | undefined => files[`./pictures/${kind}-${id}.webp`];

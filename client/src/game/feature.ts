import type { Game } from "./game";

export interface Feature {
  /** Unfinished work can land switched off. Open the game with ?with=name to try it. */
  isOffByDefault?: boolean;
  mount(game: Game): void;
}

const modules = import.meta.glob<{ default: Feature }>("../features/*/index.ts", { eager: true });

export function mountFeatures(game: Game): void {
  const switchedOn = new URLSearchParams(location.search).getAll("with");
  for (const [path, { default: feature }] of Object.entries(modules)) {
    const name = path.split("/").at(-2)!;
    if (!feature.isOffByDefault || switchedOn.includes(name)) feature.mount(game);
  }
}

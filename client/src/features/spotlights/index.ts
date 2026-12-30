import type { Feature } from "../../game/feature";

/** Everyone who opens this has the lamps, until points can buy them. */
export default {
  isOffByDefault: true,
  mount(game) {
    let isLit = true;
    game.onKey("KeyL", () => (isLit = !isLit));
    game.onFrame(() => game.bike.lights.fitSpotLamps(true, isLit));
  },
} satisfies Feature;

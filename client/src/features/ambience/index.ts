import { Ambience } from "../../audio/ambience";
import type { Feature } from "../../game/feature";

export default {
  mount(game) {
    const ambience = new Ambience();
    game.onFrame(() => ambience.update(game, game.isPlaying && game.screen !== "pause"));
  },
} satisfies Feature;

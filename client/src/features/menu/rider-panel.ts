import { buildOf, BUILDS } from "../../content/builds";
import { OUTFITS } from "../../content/catalog";
import { BODIES, dressedAs, HELMETS } from "../../content/rider-look";
import type { Game } from "../../game/game";
import { build, find } from "../../game/shell";
import { createChoices } from "./choices";

const nameOf = (choices: readonly { id: string; name: string }[], id: string) => choices.find((choice) => choice.id === id)?.name ?? "";

/** Folded away at first, so the buttons to start riding stay close on a small screen. */
export function createRiderPanel(game: Game): HTMLElement {
  const { profile } = game;
  const panel = build(`<details id="rider-look"><summary><span>Rider</span><b></b></summary></details>`);
  const worn = () => dressedAs(profile);
  const change = (choice: Partial<typeof profile>) => {
    Object.assign(profile, choice);
    game.rebuildBike();
    refresh();
  };
  const rows = [
    createChoices({ id: "bodies", title: "Badan", choices: BODIES, current: () => worn().body, choose: (body) => change({ body }) }),
    createChoices({ id: "outfits", title: "Baju", choices: OUTFITS.all, current: () => worn().id, choose: (outfit) => change({ outfit }) }),
    createChoices({ id: "helmets", title: "Helm", choices: HELMETS, current: () => worn().helmet, choose: (helmet) => change({ helmet }) }),
    createChoices({ id: "builds", title: "Postur", choices: BUILDS, current: () => buildOf(profile.build).id, choose: (build) => change({ build }) }),
  ];
  const refresh = () => {
    for (const row of rows) row.refresh();
    const { body, name, helmet, build } = worn();
    find(panel, "b").textContent = [`${nameOf(BODIES, body)} ${buildOf(build).name.toLowerCase()}`, name, `helm ${nameOf(HELMETS, helmet).toLowerCase()}`].join(", ");
  };
  panel.append(...rows.map(({ element }) => element));
  refresh();
  return panel;
}

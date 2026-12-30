import "./style.css";
import type { Feature } from "../../game/feature";
import { build, find, icon, slots } from "../../game/shell";

export default {
  mount(game) {
    const button = build(`<button type="button" id="pause" aria-label="Jeda">${icon(`<path d="M9 6v12M15 6v12"/>`)}</button>`);
    const menu = build(`
      <section id="pause-menu" class="panel" aria-label="Jeda">
        <h2>Jeda</h2>
        <button type="button" id="resume" class="primary">Lanjut</button>
        <button type="button" id="restart">Ulang dari awal</button>
        <button type="button" id="exit">Ke menu</button>
      </section>`);
    find(menu, "#resume").after(slots.settings);
    slots.tools.append(button);
    slots.screens.append(menu);

    button.addEventListener("click", () => game.show("pause"));
    find(menu, "#resume").addEventListener("click", () => game.show("ride"));
    find(menu, "#restart").addEventListener("click", () => game.restart());
    find(menu, "#exit").addEventListener("click", () => game.leave());
    game.onKey("Escape", () => {
      if (game.screen === "ride") game.show("pause");
      else if (game.screen === "pause") game.show("ride");
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && game.screen === "ride") game.show("pause");
    });
  },
} satisfies Feature;

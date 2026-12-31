import "./style.css";
import type { Feature } from "../../game/feature";
import { build, find, icon, slots } from "../../game/shell";

const SLIDERS = icon(`<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.8"/><circle cx="8" cy="17" r="2.8"/>`);

export default {
  mount() {
    const screen = build<HTMLDialogElement>(`
      <dialog id="settings" aria-labelledby="settings-title">
        <header>
          <h2 id="settings-title">Setelan</h2>
          <button type="button" id="settings-close" class="primary">Beres</button>
        </header>
        <div id="settings-sections"></div>
      </dialog>`);
    const { sound, controls, view } = slots.settings;
    find(screen, "#settings-sections").append(sound, controls, view);
    // Escape closes the settings and must not also end the pause behind them.
    screen.addEventListener("keydown", (event) => event.stopPropagation());
    find(screen, "#settings-close").addEventListener("click", () => screen.close());

    const fromMenu = build(`<button type="button" id="settings-open" aria-label="Setelan">${SLIDERS}</button>`);
    const fromPause = build(`<button type="button" id="settings-open-paused">Setelan</button>`);
    for (const opener of [fromMenu, fromPause]) opener.addEventListener("click", () => screen.showModal());
    slots.pause.append(fromPause);
    slots.screens.append(fromMenu, screen);
  },
} satisfies Feature;

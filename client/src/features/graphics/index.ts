import type { Feature } from "../../game/feature";
import { defineSetting } from "../../game/settings";
import { build, slots } from "../../game/shell";
import type { GraphicsLevel } from "../../render/graphics";

const LEVELS = ["auto", "realistic", "light"] as const satisfies readonly GraphicsLevel[];
const LABELS: Record<GraphicsLevel, string> = { auto: "otomatis", realistic: "realistis", light: "ringan" };
const graphics = defineSetting("graphics", LEVELS);

export default {
  mount(game) {
    const button = build(`<button type="button" id="graphics"></button>`);
    slots.settings.append(button);
    button.addEventListener("click", () => {
      graphics.set(LEVELS[(LEVELS.indexOf(graphics.value) + 1) % LEVELS.length]!);
    });
    graphics.watch((level) => {
      button.textContent = `Grafik: ${LABELS[level]}`;
      game.stage.setGraphics(level);
    });
  },
} satisfies Feature;

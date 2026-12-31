import "./style.css";
import type { Feature } from "../../game/feature";
import { distanceText } from "../../game/route-map";
import { settingRow } from "../../game/setting-rows";
import { defineSetting } from "../../game/settings";
import { build, find, slots } from "../../game/shell";
import { alertFor, bendsOn } from "./bends";

const mode = defineSetting("bend-alert", ["sharp", "fast", "hidden"]);

export default {
  mount(game) {
    const { road } = game;
    const bends = bendsOn(road);
    const sign = build(`
      <div id="bend-alert" hidden>
        <svg viewBox="0 0 60 60" aria-hidden="true">
          <rect x="11" y="11" width="38" height="38" rx="5" transform="rotate(45 30 30)"/>
          <path d="M37 44V32c0-5-3-7-7-7h-9M27 18l-7.500 7 7.500 7"/>
        </svg>
        <b></b>
      </div>`);
    slots.hud.append(sign);
    slots.settings.view.append(settingRow("Peringatan tikungan", mode, [["sharp", "Selalu"], ["fast", "Pas ngebut"], ["hidden", "Mati"]]));
    const text = find(sign, "b");

    game.onFrame(() => {
      const { ride } = game;
      const isRiding = game.screen === "ride" && mode.value !== "hidden" && ride.crashSecondsLeft === 0 && !ride.finished;
      const alert = isRiding ? alertFor(bends, road, ride, game.bikeSpec.tuning) : null;
      sign.hidden = !alert || (mode.value === "fast" && !alert.isTooFast);
      if (!alert || sign.hidden) return;
      sign.classList.toggle("is-right", alert.bend.side === "right");
      sign.classList.toggle("is-too-fast", alert.isTooFast);
      text.textContent = alert.isTooFast ? "Rem!" : alert.metres < 5 ? "" : distanceText(alert.metres);
    });
  },
} satisfies Feature;

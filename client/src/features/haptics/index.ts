import type { Feature } from "../../game/feature";
import { defineSetting } from "../../game/settings";
import { build, slots } from "../../game/shell";
import { Knocks } from "../../sim/ride/knocks";
import { Shaker } from "./pulse";

const vibration = defineSetting("vibration", ["on", "off"]);

export default {
  mount(game) {
    // Safari on iPhone cannot vibrate, so the choice would do nothing there.
    if (!("vibrate" in navigator)) return;
    const button = build(`<button type="button" id="vibration"></button>`);
    slots.settings.append(button);
    button.addEventListener("click", () => vibration.set(vibration.value === "on" ? "off" : "on"));
    vibration.watch((value) => (button.textContent = value === "off" ? "Getar: mati" : "Getar: nyala"));

    const knocks = new Knocks();
    const shaker = new Shaker((milliseconds) => navigator.vibrate(milliseconds));
    game.onFrame((_seconds, now) => {
      const felt = knocks.read(game.telemetry);
      if (vibration.value === "on" && game.isPlaying && game.screen !== "pause") shaker.shake(felt, now);
    });
  },
} satisfies Feature;

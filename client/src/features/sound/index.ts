import { Sound } from "../../audio/sound";
import type { Feature } from "../../game/feature";
import { defineSetting } from "../../game/settings";
import { build, slots } from "../../game/shell";

const volume = defineSetting("sound", ["on", "off"]);

export default {
  mount(game) {
    const sound = new Sound();
    const mute = build(`<button type="button" id="mute">Suara: nyala</button>`);
    slots.settings.append(mute);
    mute.addEventListener("click", () => volume.set(volume.value === "on" ? "off" : "on"));
    volume.watch((value) => {
      sound.setMuted(value === "off");
      mute.textContent = value === "off" ? "Suara: mati" : "Suara: nyala";
    });

    game.events.on("start", () => sound.start(game.bikeSpec));
    // The bike can still be downloading when a room gathers, so the engine is chosen again when the ride begins.
    game.events.on("screen", (screen) => {
      if (screen === "ride") sound.start(game.bikeSpec);
    });
    // iOS stops audio after a call or a lock, and only a finished tap may start it again.
    for (const tap of ["pointerup", "touchend", "click"]) document.addEventListener(tap, () => sound.resume());
    document.addEventListener("visibilitychange", () => (document.hidden ? sound.suspend() : sound.resume()));

    game.onFrame(() => {
      const { telemetry, controls, isPlaying, screen } = game;
      sound.update({ telemetry, isHonking: isPlaying && controls.isHonking, isRiding: isPlaying && screen !== "pause" });
    });
  },
} satisfies Feature;

import { Sound } from "../../audio/sound";
import type { Feature } from "../../game/feature";
import { defineSetting } from "../../game/settings";
import { build, slots } from "../../game/shell";
import { RideFlag } from "../../net/codec";

const HORN_REACH = 80;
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

    game.events.on("start", () => sound.start());
    // iOS stops audio after a call or a lock, and only a finished tap may start it again.
    for (const tap of ["pointerup", "touchend", "click"]) document.addEventListener(tap, () => sound.resume());
    document.addEventListener("visibilitychange", () => (document.hidden ? sound.suspend() : sound.resume()));

    game.onFrame(() => {
      const { ride, telemetry, controls, friends, isPlaying, screen } = game;
      const friendIsHonking = [...friends.values()].some(
        ({ flags, s }) => flags & RideFlag.horn && Math.abs(s - ride.s) < HORN_REACH,
      );
      sound.update({
        speed: telemetry.speed,
        throttle: telemetry.engineLoad,
        slide: Math.max(telemetry.frontSlip, telemetry.rearSlip),
        isHonking: isPlaying && (controls.isHonking || friendIsHonking),
        isRiding: isPlaying && screen !== "pause",
      });
    });
  },
} satisfies Feature;

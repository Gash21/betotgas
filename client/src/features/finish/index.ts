import "./style.css";
import type { Feature } from "../../game/feature";
import { build, find, slots } from "../../game/shell";

export default {
  mount(game) {
    const panel = build(`
      <section id="finish" class="panel" aria-live="polite">
        <h2>Sampai!</h2>
        <p><strong id="finish-time"></strong> di jalan, <span id="finish-crashes"></span></p>
        <button type="button" id="again" class="primary">Jalan lagi</button>
        <button type="button" id="back">Ke menu</button>
      </section>`);
    slots.screens.append(panel);
    find(panel, "#again").addEventListener("click", () => game.restart());
    find(panel, "#back").addEventListener("click", () => game.leave());
    game.events.on("screen", (screen) => {
      if (screen !== "finish") return;
      const { rideSeconds, ride } = game;
      const seconds = String(Math.floor(rideSeconds % 60)).padStart(2, "0");
      find(panel, "#finish-time").textContent = `${Math.floor(rideSeconds / 60)}:${seconds}`;
      find(panel, "#finish-crashes").textContent = ride.crashes ? `jatuh ${ride.crashes} kali` : "tanpa jatuh";
    });
  },
} satisfies Feature;

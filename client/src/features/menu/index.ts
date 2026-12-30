import "./style.css";
import { BIKES } from "../../content/catalog";
import type { Feature } from "../../game/feature";
import type { Game } from "../../game/game";
import { BIKE_COLORS, saveProfile } from "../../game/profile";
import { build, find, slots } from "../../game/shell";
import { createRoomCode, normalizeRoomCode } from "../../net/room";
import { createChoices } from "./choices";
import { createRiderPanel } from "./rider-panel";

function colorChoice(game: Game, color: string, index: number): HTMLElement {
  const label = build(`<label><input type="radio" name="color" /><i></i></label>`);
  const radio = find<HTMLInputElement>(label, "input");
  radio.checked = color === game.profile.color;
  radio.setAttribute("aria-label", `Warna ${index + 1}`);
  find(label, "i").style.setProperty("--color", color);
  radio.addEventListener("change", () => {
    game.profile.color = color;
    game.rebuildBike();
  });
  return label;
}

const createBikeChoices = (game: Game) => createChoices({
  id: "bikes",
  title: "Motor",
  choices: BIKES.all,
  current: () => game.profile.bike,
  choose: (bike) => {
    game.profile.bike = bike;
    game.rebuildBike();
  },
}).element;

export default {
  mount(game) {
    const form = build<HTMLFormElement>(`
      <form id="join" autocomplete="off">
        <label for="rider-name">Nama</label>
        <input id="rider-name" maxlength="12" required placeholder="Nama lo" />
        <fieldset id="colors"><legend>Warna motor</legend></fieldset>
        <button type="submit" id="ride-room" class="primary">Bikin room</button>
        <button type="button" id="ride-alone">Gas sendiri</button>
        <div class="code-row">
          <label for="room-code">Punya kode room?</label>
          <input id="room-code" maxlength="8" placeholder="ABC234" autocapitalize="characters" spellcheck="false" />
        </div>
        <p id="menu-message" role="alert"></p>
      </form>`);
    slots.menu.append(form);
    const name = find<HTMLInputElement>(form, "#rider-name");
    const code = find<HTMLInputElement>(form, "#room-code");
    const message = find(form, "#menu-message");
    const colors = find(form, "#colors");
    colors.append(...BIKE_COLORS.map((color, index) => colorChoice(game, color, index)));
    colors.before(createBikeChoices(game));
    colors.after(createRiderPanel(game));
    name.value = game.profile.name;
    code.value = normalizeRoomCode(location.hash) ?? "";

    const nameRoomAction = () => {
      find(form, "#ride-room").textContent = code.value.trim() ? "Masuk room" : "Bikin room";
    };
    nameRoomAction();
    code.addEventListener("input", nameRoomAction);

    const start = (roomCode: string | null) => {
      game.profile.name = name.value.trim();
      if (!game.profile.name) {
        name.reportValidity();
        return;
      }
      saveProfile(game.profile);
      (document.activeElement as HTMLElement | null)?.blur();
      message.textContent = "";
      game.start(roomCode);
    };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!code.value.trim()) return start(createRoomCode());
      const roomCode = normalizeRoomCode(code.value);
      if (roomCode) start(roomCode);
      else message.textContent = "Kode room isinya 6 huruf atau angka, tanpa I, L, O, 0 dan 1.";
    });
    find(form, "#ride-alone").addEventListener("click", () => start(null));
    game.events.on("leave", (text) => (message.textContent = text));
  },
} satisfies Feature;

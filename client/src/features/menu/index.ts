import "./style.css";
import { chooseRoute } from "../../game/chosen-route";
import type { Feature } from "../../game/feature";
import { saveProfile } from "../../game/profile";
import { build, find, icon, slots } from "../../game/shell";
import { createRoomCode, normalizeRoomCode } from "../../net/room";
import { createGarage } from "./garage";

const GROUP = icon(`<circle cx="9" cy="8" r="3.500" /><path d="M2.500 19.500c0-3.800 2.800-6.500 6.500-6.500s6.500 2.700 6.500 6.500M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 13.600c2.200 1 3.500 3.200 3.500 5.900" />`);
const THROTTLE = icon(`<path d="M6 12l6-6 6 6M6 19l6-6 6 6" />`);

export default {
  mount(game) {
    const form = build<HTMLFormElement>(`
      <form id="join" autocomplete="off">
        <div class="field">
          <label for="rider-name">Nama</label>
          <input id="rider-name" maxlength="12" required placeholder="Nama lo" />
        </div>
        <div class="field">
          <label for="room-code">Kode room (kalau ada)</label>
          <input id="room-code" maxlength="8" placeholder="ABC234" autocapitalize="characters" spellcheck="false" />
        </div>
        <button type="submit" id="ride-room" class="primary">${GROUP}<span></span></button>
        <button type="button" id="ride-alone">${THROTTLE}<span>Gas sendiri</span></button>
        <p id="menu-message" role="alert"></p>
      </form>`);
    slots.menu.append(form);
    const name = find<HTMLInputElement>(form, "#rider-name");
    const code = find<HTMLInputElement>(form, "#room-code");
    const message = find(form, "#menu-message");
    const openRoute = (id: string) => {
      // The page loads again, so what is typed has to be kept first.
      saveProfile({ ...game.profile, name: name.value.trim() });
      const roomCode = normalizeRoomCode(code.value);
      if (roomCode) history.replaceState(null, "", `#${roomCode}`);
      chooseRoute(id);
    };
    find(form, "#ride-room").before(createGarage(game, openRoute));
    name.value = game.profile.name;
    code.value = normalizeRoomCode(location.hash) ?? "";

    const nameRoomAction = () => {
      find(form, "#ride-room span").textContent = code.value.trim() ? "Masuk room" : "Bikin room";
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

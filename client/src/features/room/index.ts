import "./style.css";
import { visitRoute } from "../../game/chosen-route";
import type { Feature } from "../../game/feature";
import type { Game } from "../../game/game";
import { build, find, icon, showNotice, slots } from "../../game/shell";
import { RideFlag } from "../../net/codec";
import { Room, type RejectReason, type RosterEntry } from "../../net/room";
import { Friends } from "./friends";
import { checkRoute, rejoinAfterLoading, takeRejoin } from "./room-route";

const SEND_INTERVAL_MS = 100;
const INVITE = `<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5c0-3.6 2.8-5.6 6.2-5.6s6.2 2 6.2 5.6M18.5 8v6M15.5 11h6"/>`;
const REJECTIONS: Record<RejectReason, string> = {
  full: "Room ini udah penuh, maksimal 8 motor.",
  version: "Versi game berubah. Muat ulang halaman ini.",
  invalid: "Nama atau kode room ditolak server.",
};
const ROUTE_PROBLEMS = {
  unknown: "Rute room ini belum ada di game lo. Muat ulang halaman ini.",
  moved: "Room ini udah ganti rute. Masuk lagi buat ikut.",
};

function sendRide(room: Room, { ride, input, controls, screen, telemetry }: Game): void {
  const isPaused = document.hidden || screen === "pause";
  let flags = 0;
  if (input.frontBrake > 0.05 || input.rearBrake > 0.05) flags |= RideFlag.brake;
  if (controls.isHonking) flags |= RideFlag.horn;
  if (ride.crashSecondsLeft > 0) flags |= RideFlag.crashed;
  if (isPaused) flags |= RideFlag.paused;
  if (ride.standing > 0.5) flags |= RideFlag.standing;
  const { s, d, heading, lean, wheelie } = ride;
  room.send({
    flags, s, d, heading, lean, wheelie,
    speed: isPaused ? 0 : ride.speed, steer: input.steer, gesture: 0, engine: telemetry.engineSpeed,
  });
}

function riderRow({ id, name, color }: RosterEntry, ownId: number): HTMLElement {
  const row = build(`<li><i></i><span></span></li>`);
  find(row, "i").style.setProperty("--color", color);
  find(row, "span").textContent = id === ownId ? `${name} (lo)` : name;
  return row;
}

async function invite(roomCode: string | null, route: string): Promise<void> {
  const address = new URL(location.href);
  address.searchParams.set("route", route);
  const url = address.href;
  try {
    if (navigator.share) await navigator.share({ title: "Betot Gas", text: "Touring bareng yuk", url });
    else {
      await navigator.clipboard.writeText(url);
      showNotice("Link room disalin");
    }
  } catch (error) {
    const wasCancelled = error instanceof DOMException && error.name === "AbortError";
    if (!wasCancelled) showNotice(`Kode room: ${roomCode}`);
  }
}

export default {
  mount(game) {
    const riders = build(`<ol id="riders"></ol>`);
    const share = build(
      `<button type="button" id="share" aria-label="Ajak teman" hidden>${icon(INVITE)}<span>Ajak teman</span></button>`,
    );
    slots.hud.append(riders);
    slots.tools.append(share);
    share.addEventListener("click", () => invite(game.roomCode, game.road.route.id));

    const friends = new Friends(game);
    let room: Room | null = null;

    game.events.on("start", (code) => {
      if (!code) return;
      let wasConnected = false;
      room = new Room(code, { ...game.profile }, game.road.route.id, {
        onRoster(players, ownId) {
          game.parkingSpot = ownId;
          riders.replaceChildren(...players.map((player) => riderRow(player, ownId)));
          friends.setRoster(players.filter(({ id }) => id !== ownId));
        },
        onStates: (states) => friends.receive(states),
        onConnectionChange(isConnected, roomRoute) {
          const check = isConnected ? checkRoute(roomRoute, game.road.route, wasConnected) : "same";
          if (check === "unknown" || check === "moved") return game.leave(ROUTE_PROBLEMS[check]);
          if (check === "follow") {
            room?.leave();
            rejoinAfterLoading(code);
            visitRoute(roomRoute!);
            return;
          }
          if (isConnected) showNotice(wasConnected ? "Nyambung lagi" : `Room ${code}, rute ${game.road.route.name}`);
          else {
            friends.clear();
            showNotice("Koneksi putus, nyoba lagi...", true);
          }
          wasConnected ||= isConnected;
        },
        onMessage: (name, data, from) => game.roomMessages.receive(name, data, from),
        onRejected: (reason) => game.leave(REJECTIONS[reason]),
      });
      const joined = room;
      game.roomMessages.connect((name, data) => joined.sendMessage(name, data));
      share.hidden = false;
      history.replaceState(null, "", `#${code}`);
    });

    game.events.on("leave", () => {
      room?.leave();
      game.parkingSpot = 0;
      game.roomMessages.connect(null);
      room = null;
      friends.clear();
      riders.replaceChildren();
      share.hidden = true;
      showNotice("");
      history.replaceState(null, "", location.pathname + location.search);
    });

    const rejoinCode = takeRejoin();
    // The game shows its menu right after the features are mounted, so this has to wait for that.
    if (rejoinCode) queueMicrotask(() => game.start(rejoinCode));

    game.onFrame((seconds, now) => friends.update(seconds, now));
    setInterval(() => {
      if (room && game.isPlaying) sendRide(room, game);
    }, SEND_INTERVAL_MS);
  },
} satisfies Feature;

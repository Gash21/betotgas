import "./style.css";
import type { Feature } from "../../game/feature";
import { build, find, slots } from "../../game/shell";
import { between, Cinema, type Around } from "../../render/cinema";

interface Shot {
  seconds: number;
  from: Around;
  to: Around;
}

/** First the bike with the road and the meeting point behind it, then up and around to the rider's back. */
const SHOTS: readonly Shot[] = [
  {
    seconds: 3.2,
    from: { angle: 0.62, distance: 4.4, height: 0.55, look: 0.85, fov: 44 },
    to: { angle: 0.3, distance: 5.4, height: 0.95, look: 1, fov: 44 },
  },
  {
    seconds: 3,
    from: { angle: 1.75, distance: 6.4, height: 1.1, look: 0.95, fov: 50 },
    to: { angle: 2.7, distance: 5.6, height: 2.5, look: 1.1, fov: 54 },
  },
];
const BESIDE_TITLE = 0.3;
const FLIGHT_SECONDS = 1.3;
const SKIPPED_FLIGHT_SECONDS = 0.6;
const MOVED_DISTANCE = 0.4;

export default {
  mount(game) {
    const { route, length } = game.road;
    const cinema = new Cinema(game.stage.camera, (x, z) => game.groundHeight(x, z));
    const title = build(`
      <div id="opening" aria-hidden="true">
        <p><strong></strong><span></span></p>
        <small>Sentuh buat langsung jalan</small>
      </div>`);
    find(title, "strong").textContent = route.name;
    find(title, "span").textContent = `${(length / 1000).toFixed(1).replace(".", ",")} km`;
    slots.screens.append(title);

    let shownSeconds: number | null = null;
    let startsAt = 0;
    let lastScreen = game.screen;

    const end = (flightSeconds: number) => {
      if (shownSeconds === null) return;
      shownSeconds = null;
      document.body.classList.remove("is-opening");
      if (flightSeconds > 0) cinema.startFlight(flightSeconds);
    };
    const skip = () => {
      if (game.screen === "ride") end(SKIPPED_FLIGHT_SECONDS);
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);

    game.events.on("screen", (screen) => {
      const isNewRide = screen === "ride" && lastScreen !== "pause";
      lastScreen = screen;
      if (screen !== "ride" && screen !== "pause") end(0);
      if (!isNewRide) return;
      cinema.stop();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      shownSeconds = 0;
      startsAt = game.ride.s;
      document.body.classList.add("is-opening");
    });

    game.cameraViews.unshift((pose, seconds) => {
      if (shownSeconds === null) return false;
      if (game.screen === "ride") shownSeconds += seconds;
      let left = shownSeconds;
      const shot = SHOTS.find(({ seconds: length }) => {
        if (left < length) return true;
        left -= length;
        return false;
      });
      if (!shot || Math.abs(pose.s - startsAt) > MOVED_DISTANCE) {
        end(shot ? SKIPPED_FLIGHT_SECONDS : FLIGHT_SECONDS);
        return false;
      }
      const heading = game.road.at(pose.s).heading + pose.heading;
      cinema.circle(game.bike.root.position, heading, between(shot.from, shot.to, left / shot.seconds));
      if (game.stage.camera.aspect < 1) cinema.moveBike(0, 0.1);
      else cinema.moveBike(BESIDE_TITLE, 0);
      return true;
    });
    game.onFrame((seconds) => {
      if (game.screen === "ride") cinema.fly(game.bike.root.position, seconds);
    });
  },
} satisfies Feature;

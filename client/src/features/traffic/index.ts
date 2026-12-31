import "@fontsource/kaushan-script/latin-400.css";
import type { Feature } from "../../game/feature";
import type { Game } from "../../game/game";
import { RideFlag } from "../../net/codec";
import { ContactWatch } from "../../sim/traffic/contact";
import { drivenLength, Traffic, type RoadUser } from "../../sim/traffic/traffic";
import { FleetView } from "./fleet-view";
import { PLACES_MESSAGE, SharedTraffic } from "./shared-traffic";

/** A longer gap between frames means the phone was asleep. */
const ASLEEP_MS = 1000;
const TOKENS = 2 ** 31;
const AUTOPILOT_BRAKING = 8;
const PARKED_BESIDE = -2.7;

/** Drivers go past a bike that stands on the verge after the finish. */
const isParked = ({ s, d, speed, isDown }: RoadUser, finish: number) => s > finish && d < PARKED_BESIDE && speed < 0.5 && !isDown;

function ridersOf({ ride, screen, friends, road }: Game): RoadUser[] {
  const riders: RoadUser[] = [];
  if (screen !== "pause") {
    const { s, d, speed, heading, crashSecondsLeft } = ride;
    riders.push({ s, d, speed: speed * Math.cos(heading), isDown: crashSecondsLeft > 0 });
  }
  for (const { s, d, speed, heading, flags } of friends.values()) {
    if (flags & RideFlag.paused) continue;
    riders.push({ s, d, speed: speed * Math.cos(heading), isDown: (flags & RideFlag.crashed) !== 0 });
  }
  return riders.filter((rider) => !isParked(rider, road.length));
}

function mount(game: Game): void {
  const { road } = game;
  const contacts = new ContactWatch();
  let traffic: Traffic;
  let shared: SharedTraffic;
  let view: FleetView | null = null;
  let hadFriends = false;
  let lastFrame = 0;
  let lastRideSeconds = 0;

  const startOver = () => {
    traffic = new Traffic(road, `${road.route.id}/${game.roomCode ?? Math.random()}`);
    shared = new SharedTraffic(traffic, road.route.id, drivenLength(road), Math.floor(Math.random() * TOKENS));
    shared.restart(performance.now(), Date.now());
    contacts.reset();
  };
  startOver();
  FleetView.load(road, traffic!.vehicles.length).then(
    (loaded) => {
      view = loaded;
      game.stage.scene.add(loaded.root);
    },
    (error: unknown) => console.warn("Traffic did not load", error),
  );

  game.events.on("start", startOver);
  game.roomMessages.on(PLACES_MESSAGE, (data) => shared.receive(data, performance.now()));

  game.onFrame((seconds, now) => {
    if (!view) return;
    view.root.visible = game.isPlaying;
    const gap = now - lastFrame;
    lastFrame = now;
    if (!game.isPlaying) return;

    const isAlone = game.roomCode === null;
    if (isAlone && game.rideSeconds < lastRideSeconds) startOver();
    lastRideSeconds = game.rideSeconds;
    if (isAlone && game.screen === "pause") return;

    const hasFriends = game.friends.size > 0;
    if (gap > ASLEEP_MS || (hadFriends && !hasFriends)) shared.restart(now, Date.now());
    hadFriends = hasFriends;
    const message = shared.nextMessage(now, hasFriends);
    if (message) game.roomMessages.send(PLACES_MESSAGE, message);

    traffic.update(seconds, ridersOf(game), !shared.isFollowing(now));
    const places = traffic.vehicles.map((vehicle) => traffic.shownAt(vehicle));
    view.update(traffic.vehicles, places, game.stage.camera.position);
    if (game.screen !== "ride") {
      contacts.reset();
      return;
    }
    if (game.autopilotSpeed !== null && game.ride.crashSecondsLeft <= 0) {
      const { ride } = game;
      const fastest = Math.max(traffic.followingSpeed({ ...ride, isDown: false }), ride.speed - AUTOPILOT_BRAKING * seconds);
      if (fastest < ride.speed) game.ride = { ...ride, speed: fastest };
    }
    const crashesBefore = game.ride.crashes;
    game.ride = contacts.check(game.ride, traffic.vehicles, places);
    if (game.ride.crashes > crashesBefore) game.events.emit("crash", undefined);
  });
}

export default { mount } satisfies Feature;

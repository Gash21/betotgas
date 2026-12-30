import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import { Vector3 } from "three";
import { RideFlag, wheelieFlags, wheelieFromFlags, type PlayerState } from "./net/codec";
import { FriendMotion } from "./net/friend-motion";
import { createRoomCode, normalizeRoomCode, Room, type Profile, type RejectReason, type RosterEntry } from "./net/room";
import { autopilotInput } from "./ride/autopilot";
import { startingState, step, STEP_SECONDS, type RideInput, type RideState } from "./ride/bike";
import { MATIC } from "./ride/tuning";
import { createRoad, LANE_CENTER } from "./road/road";
import { BikeView, type BikePose } from "./scene/bike-view";
import { loadModels } from "./scene/models";
import { Stage } from "./scene/stage";
import { createSky } from "./scene/sky";
import { World } from "./scene/world";
import { Controls } from "./ui/controls";
import { Sound } from "./ui/sound";
import { requestTilt } from "./ui/tilt";

const BIKE_COLORS = ["#d8342b", "#f2a413", "#2f7d4f", "#2a62b8", "#e9e4d6", "#33363b"];
const SEND_INTERVAL_MS = 100;
const MAX_CATCH_UP_SECONDS = 0.1;
const NOTICE_MS = 3500;
const SHORTEST_PRAISED_WHEELIE_SECONDS = 1;
const FRIEND_POSE_BLEND_PER_SECOND = 7;
const PROFILE_STORAGE_KEY = "betotgas-profile";
const REJECTIONS: Record<RejectReason, string> = {
  full: "Room ini udah penuh, maksimal 8 motor.",
  version: "Versi game berubah. Muat ulang halaman ini.",
  invalid: "Nama atau kode room ditolak server.",
};

type Screen = "loading" | "menu" | "ride" | "pause" | "finish";
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const nameInput = element<HTMLInputElement>("rider-name");
const codeInput = element<HTMLInputElement>("room-code");
const road = createRoad();
const sound = new Sound();
const controls = new Controls(element("steer-pad"), {
  throttle: element("throttle"),
  frontBrake: element("front-brake"),
  rearBrake: element("rear-brake"),
  horn: element("horn"),
  lift: element("lift"),
});

function loadProfile(): Profile {
  try {
    const { name, color } = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}");
    return { name: String(name ?? ""), color: BIKE_COLORS.includes(color) ? color : BIKE_COLORS[0]! };
  } catch {
    return { name: "", color: BIKE_COLORS[0]! };
  }
}

function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing can refuse storage, and the game works without it.
  }
}

function showScreen(screen: Screen): void {
  document.body.dataset.screen = screen;
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function showNotice(text: string, isSticky = false): void {
  element("notice").textContent = text;
  clearTimeout(noticeTimer);
  if (!isSticky) noticeTimer = setTimeout(() => (element("notice").textContent = ""), NOTICE_MS);
}

function poseOf(state: RideState, input: RideInput): BikePose {
  return {
    ...state,
    steer: input.steer,
    isBraking: input.frontBrake > 0.05 || input.rearBrake > 0.05,
    isFallen: state.crashSecondsLeft > 0,
  };
}

interface Friend {
  profile: RosterEntry;
  view: BikeView;
  motion: FriendMotion | null;
  wheelie: number;
  standing: number;
}

async function start(): Promise<void> {
  const stage = new Stage(element<HTMLCanvasElement>("view"));
  const models = await loadModels((share) => {
    element("loading-share").textContent = String(Math.round(share * 100));
  });
  await document.fonts.load("italic 800 40px 'Barlow Condensed'").catch(() => []);
  const world = new World(road, models, stage.reflectionsOf(createSky()));
  const friends = new Map<number, Friend>();
  const profile = loadProfile();

  let screen: Screen = "menu";
  let ride = startingState(60);
  let input: RideInput = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };
  let ownBike = new BikeView(models, profile.color, profile.name, false);
  let isCockpit = false;
  let wheelieSeconds = 0;
  const eye = new Vector3();
  const rearWheel = new Vector3();
  let room: Room | null = null;
  let rideSeconds = 0;
  let leftoverSeconds = 0;
  let lastFrame = performance.now();
  world.scene.add(ownBike.root);

  const isPlaying = () => screen !== "menu";
  const changeScreen = (next: Screen) => {
    screen = next;
    showScreen(next);
  };

  const repaintBike = () => {
    ownBike.dispose();
    ownBike = new BikeView(models, profile.color, profile.name, false);
    world.scene.add(ownBike.root);
  };

  const removeFriend = (id: number) => {
    friends.get(id)?.view.dispose();
    friends.delete(id);
  };

  const showRiders = (players: RosterEntry[], ownId: number) => {
    element("riders").replaceChildren(
      ...players.map((player) => {
        const item = document.createElement("li");
        const swatch = document.createElement("i");
        swatch.style.setProperty("--color", player.color);
        item.append(swatch, player.id === ownId ? `${player.name} (lo)` : player.name);
        return item;
      }),
    );
  };

  const receiveRoster = (players: RosterEntry[], ownId: number) => {
    showRiders(players, ownId);
    const others = new Map(players.filter(({ id }) => id !== ownId).map((player) => [player.id, player]));
    for (const id of [...friends.keys()]) if (!others.has(id)) removeFriend(id);
    for (const [id, player] of others) {
      const known = friends.get(id)?.profile;
      if (known?.name === player.name && known.color === player.color) continue;
      removeFriend(id);
      const view = new BikeView(models, player.color, player.name, true);
      view.root.visible = false;
      world.scene.add(view.root);
      friends.set(id, { profile: player, view, motion: null, wheelie: 0, standing: 0 });
    }
  };

  const receiveStates = (states: PlayerState[], ownId: number) => {
    const now = performance.now();
    for (const state of states) {
      const friend = friends.get(state.id);
      if (!friend || state.id === ownId) continue;
      if (friend.motion) friend.motion.receive(state, now);
      else friend.motion = new FriendMotion(state, now, road.length);
    }
  };

  const leaveRoom = () => {
    room?.leave();
    room = null;
    for (const id of [...friends.keys()]) removeFriend(id);
    element("riders").replaceChildren();
    delete document.body.dataset.online;
    history.replaceState(null, "", location.pathname);
  };

  const backToMenu = (message = "") => {
    leaveRoom();
    ride = startingState(60);
    element("menu-message").textContent = message;
    element("notice").textContent = "";
    changeScreen("menu");
  };

  const restart = () => {
    ride = startingState(10, room ? LANE_CENTER + (Math.random() - 0.5) * 1.6 : LANE_CENTER);
    rideSeconds = 0;
    stage.snapTo(poseOf(ride, input));
    changeScreen("ride");
  };

  const joinRoom = (code: string) => {
    let wasConnected = false;
    room = new Room(code, { ...profile }, {
      onRoster: receiveRoster,
      onStates: receiveStates,
      onConnectionChange(isConnected) {
        if (isConnected) showNotice(wasConnected ? "Nyambung lagi" : `Room ${code}`);
        else {
          for (const id of [...friends.keys()]) removeFriend(id);
          showNotice("Koneksi putus, nyoba lagi...", true);
        }
        wasConnected ||= isConnected;
      },
      onRejected: (reason) => backToMenu(REJECTIONS[reason]),
    });
    document.body.dataset.online = "";
    history.replaceState(null, "", `#${code}`);
  };

  const startRide = (code: string | null) => {
    profile.name = nameInput.value.trim();
    if (!profile.name) {
      nameInput.reportValidity();
      return;
    }
    saveProfile(profile);
    (document.activeElement as HTMLElement | null)?.blur();
    element("menu-message").textContent = "";
    sound.start();
    repaintBike();
    if (code) joinRoom(code);
    restart();
  };

  nameInput.value = profile.name;
  codeInput.value = normalizeRoomCode(location.hash) ?? "";
  const showRoomAction = () => {
    element("ride-room").textContent = codeInput.value.trim() ? "Masuk room" : "Bikin room";
  };
  showRoomAction();
  codeInput.addEventListener("input", showRoomAction);
  element("colors").append(
    ...BIKE_COLORS.map((color, index) => {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "color";
      radio.checked = color === profile.color;
      radio.setAttribute("aria-label", `Warna ${index + 1}`);
      radio.addEventListener("change", () => {
        profile.color = color;
        repaintBike();
      });
      const swatch = document.createElement("i");
      swatch.style.setProperty("--color", color);
      label.append(radio, swatch);
      return label;
    }),
  );

  element("join").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!codeInput.value.trim()) return startRide(createRoomCode());
    const code = normalizeRoomCode(codeInput.value);
    if (code) startRide(code);
    else element("menu-message").textContent = "Kode room isinya 6 huruf atau angka, tanpa I, L, O, 0 dan 1.";
  });
  element("ride-alone").addEventListener("click", () => startRide(null));
  element("again").addEventListener("click", restart);
  element("back").addEventListener("click", () => backToMenu());
  element("exit").addEventListener("click", () => backToMenu());
  element("restart").addEventListener("click", restart);
  element("pause").addEventListener("click", () => changeScreen("pause"));
  element("resume").addEventListener("click", () => changeScreen("ride"));
  const toggleCamera = () => {
    isCockpit = !isCockpit;
    element("camera").setAttribute("aria-pressed", String(isCockpit));
  };
  const toggleStanding = () => {
    controls.isStanding = !controls.isStanding;
    element("stand").setAttribute("aria-pressed", String(controls.isStanding));
  };
  element("camera").addEventListener("click", toggleCamera);
  element("stand").addEventListener("pointerdown", (event) => {
    event.preventDefault();
    toggleStanding();
  });
  window.addEventListener("keydown", ({ code }) => {
    if (code === "KeyC" && isPlaying()) toggleCamera();
    if (code === "KeyF" && isPlaying()) toggleStanding();
    if (code !== "Escape") return;
    if (screen === "ride") changeScreen("pause");
    else if (screen === "pause") changeScreen("ride");
  });
  element("mute").addEventListener("click", () => {
    element("mute").textContent = sound.toggleMuted() ? "Suara: mati" : "Suara: nyala";
  });
  element("steer-mode").addEventListener("click", async () => {
    const wantsTilt = !controls.isTiltSteering;
    if (wantsTilt && !(await requestTilt())) {
      element("steer-mode").textContent = "Belok: geser jari (sensor ditolak)";
      return;
    }
    controls.isTiltSteering = wantsTilt;
    document.body.toggleAttribute("data-tilt", wantsTilt);
    element("steer-mode").textContent = wantsTilt ? "Belok: miringin HP" : "Belok: geser jari";
  });
  element("share").addEventListener("click", async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: "Betot Gas", text: "Touring bareng yuk", url });
      else {
        await navigator.clipboard.writeText(url);
        showNotice("Link room disalin");
      }
    } catch (error) {
      const wasCancelled = error instanceof DOMException && error.name === "AbortError";
      if (!wasCancelled) showNotice(`Kode room: ${room?.code}`);
    }
  });

  setInterval(() => {
    if (!room || !isPlaying()) return;
    let flags = 0;
    if (input.frontBrake > 0.05 || input.rearBrake > 0.05) flags |= RideFlag.brake;
    if (controls.isHonking) flags |= RideFlag.horn;
    if (ride.crashSecondsLeft > 0) flags |= RideFlag.crashed;
    const isPaused = document.hidden || screen === "pause";
    if (isPaused) flags |= RideFlag.paused;
    if (ride.standing > 0.5) flags |= RideFlag.standing;
    flags |= wheelieFlags(ride.wheelie);
    const { s, d, heading, lean } = ride;
    room.send({ flags, s, d, heading, lean, speed: isPaused ? 0 : ride.speed });
  }, SEND_INTERVAL_MS);

  // iOS stops audio after a call or a lock, and only a finished tap may start it again.
  for (const tap of ["pointerup", "touchend", "click"]) document.addEventListener(tap, () => sound.resume());

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return sound.resume();
    sound.suspend();
    if (screen === "ride") changeScreen("pause");
  });

  const advanceRide = (seconds: number) => {
    const crashesBefore = ride.crashes;
    leftoverSeconds += seconds;
    while (leftoverSeconds >= STEP_SECONDS) {
      if (screen === "menu") input = autopilotInput(ride, road, MATIC, 11);
      ride = step(ride, input, road, MATIC);
      if (screen === "ride") rideSeconds += STEP_SECONDS;
      leftoverSeconds -= STEP_SECONDS;
    }
    if (ride.wheelie > 0.1) wheelieSeconds += seconds;
    else {
      if (wheelieSeconds > SHORTEST_PRAISED_WHEELIE_SECONDS && ride.crashSecondsLeft === 0) {
        showNotice(`Wheelie ${wheelieSeconds.toFixed(1).replace(".", ",")} detik!`);
      }
      wheelieSeconds = 0;
    }
    if (screen === "ride" && ride.crashes > crashesBefore) {
      wheelieSeconds = 0;
      showNotice("Jatuh! Bentar, bangun dulu.");
      navigator.vibrate?.(200);
    }
    if (screen === "menu" && ride.finished) ride = startingState(60);
    if (screen === "ride" && ride.finished) {
      const minutes = Math.floor(rideSeconds / 60);
      element("finish-time").textContent = `${minutes}:${String(Math.floor(rideSeconds % 60)).padStart(2, "0")}`;
      element("finish-crashes").textContent = ride.crashes ? `jatuh ${ride.crashes} kali` : "tanpa jatuh";
      changeScreen("finish");
    }
  };

  const updateFriends = (now: number, seconds: number): boolean => {
    let isHonking = false;
    const blend = Math.min(seconds * FRIEND_POSE_BLEND_PER_SECOND, 1);
    for (const friend of friends.values()) {
      const { view, motion } = friend;
      view.root.visible = motion !== null;
      if (!motion) continue;
      const pose = motion.poseAt(now);
      isHonking ||= Boolean(pose.flags & RideFlag.horn) && Math.abs(pose.s - ride.s) < 80;
      friend.wheelie += (wheelieFromFlags(pose.flags) - friend.wheelie) * blend;
      friend.standing += ((pose.flags & RideFlag.standing ? 1 : 0) - friend.standing) * blend;
      view.update({
        ...pose,
        wheelie: friend.wheelie,
        standing: friend.standing,
        steer: 0,
        frontHeight: road.bumpHeight(pose.s + 0.66),
        rearHeight: road.bumpHeight(pose.s - 0.66),
        isBraking: Boolean(pose.flags & RideFlag.brake),
        isFallen: Boolean(pose.flags & RideFlag.crashed),
      }, road, seconds, stage.camera.position);
    }
    return isHonking;
  };

  if (import.meta.env.DEV) {
    Object.assign(window, { jumpTo: (s: number, speed = 12) => (ride = { ...startingState(s), speed }), readRide: () => ride });
  }

  stage.snapTo(poseOf(ride, input));
  changeScreen("menu");
  stage.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const frameSeconds = (now - lastFrame) / 1000;
    const seconds = Math.min(frameSeconds, MAX_CATCH_UP_SECONDS);
    lastFrame = now;

    if (screen !== "menu") input = controls.read(seconds);
    if (screen !== "pause") advanceRide(seconds);
    const pose = poseOf(ride, input);
    ownBike.update(pose, road, seconds, stage.camera.position);
    ownBike.root.updateWorldMatrix(true, true);
    const seesCockpit = isCockpit && screen !== "menu" && !pose.isFallen;
    ownBike.showFromCockpit(seesCockpit);
    if (seesCockpit) stage.rideAlong(pose, ownBike.eyePosition(eye), road);
    else stage.follow(pose, road, seconds);
    world.splash(ownBike.rearWheelPosition(rearWheel), ride.s, screen === "pause" ? 0 : ride.speed, seconds);
    const friendIsHonking = updateFriends(now, seconds);
    world.update(stage.camera.position, ownBike.root.position, ride.s, seconds);
    sound.update({
      speed: ride.speed,
      throttle: input.throttle,
      slide: Math.max(ride.frontSlide, ride.rearSlide),
      isHonking: isPlaying() && (controls.isHonking || friendIsHonking),
      isRiding: isPlaying() && screen !== "pause",
    });
    element("speed").textContent = String(Math.round(ride.speed * 3.6));
    element("progress-bar").style.transform = `scaleX(${ride.s / road.length})`;
    stage.render(world.scene, seconds);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  element("loading").textContent = "Gagal memuat game. Cek koneksi, lalu muat ulang halaman.";
});

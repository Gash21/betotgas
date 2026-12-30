import { Vector3 } from "three";
import { BikeView, type BikePose } from "../bike/bike-view";
import type { Models } from "../content/models";
import { Controls } from "../input/controls";
import type { FriendPose } from "../net/friend-motion";
import { Atmosphere } from "../render/atmosphere";
import { CameraRig } from "../render/camera-rig";
import { Stage } from "../render/stage";
import { autopilotInput } from "../sim/ride/autopilot";
import { startingState, step, STEP_SECONDS, type RideInput, type RideState } from "../sim/ride/bike";
import { MATIC } from "../sim/ride/tuning";
import { createRoad, LANE_CENTER } from "../sim/road/road";
import { World } from "../world/world";
import { Events, type GameEvents, type Screen } from "./events";
import type { Profile } from "./profile";

const MAX_CATCH_UP_SECONDS = 0.1;
const MENU_START = 60;
const MENU_SPEED = 11;
const ROAD_START = 10;

/** Places the camera for this frame and returns true, or returns false to let the next view try. */
export type CameraView = (pose: BikePose, seconds: number) => boolean;
export type FrameListener = (seconds: number, now: number) => void;

function poseOf(state: RideState, input: RideInput): BikePose {
  return {
    ...state,
    steer: input.steer,
    isBraking: input.frontBrake > 0.05 || input.rearBrake > 0.05,
    isFallen: state.crashSecondsLeft > 0,
  };
}

/** The ride in progress. Features read it, listen to its events and add frame listeners. */
export class Game {
  readonly road = createRoad();
  readonly controls = new Controls();
  readonly events = new Events<GameEvents>();
  readonly rig: CameraRig;
  /** The first view that claims a frame wins. The chase camera is the fallback. */
  readonly cameraViews: CameraView[] = [];
  /** Other riders in the room, by player id. */
  readonly friends = new Map<number, FriendPose>();

  screen: Screen = "menu";
  roomCode: string | null = null;
  ride: RideState = startingState(MENU_START);
  rideSeconds = 0;
  input: RideInput = this.controls.read(0);
  bike: BikeView;

  private readonly world: World;
  private readonly atmosphere: Atmosphere;
  private readonly frameListeners: FrameListener[] = [];
  private readonly rearWheel = new Vector3();
  private leftoverSeconds = 0;
  private lastFrame = performance.now();

  constructor(readonly stage: Stage, readonly models: Models, readonly profile: Profile) {
    this.rig = new CameraRig(stage.camera);
    this.atmosphere = new Atmosphere(stage.scene, (sky) => stage.reflectionsOf(sky));
    this.world = new World(this.road, models);
    this.bike = this.createBike();
    stage.scene.add(this.world.root);
  }

  get isPlaying(): boolean {
    return this.screen !== "menu";
  }

  onFrame(listener: FrameListener): void {
    this.frameListeners.push(listener);
  }

  onKey(code: string, action: () => void): void {
    window.addEventListener("keydown", (event) => {
      if (event.code === code && !event.repeat && this.isPlaying) action();
    });
  }

  show(screen: Screen): void {
    this.screen = screen;
    document.body.dataset.screen = screen;
    this.events.emit("screen", screen);
  }

  start(roomCode: string | null): void {
    this.roomCode = roomCode;
    this.rebuildBike();
    this.events.emit("start", roomCode);
    this.restart();
  }

  restart(): void {
    const spread = this.roomCode ? (Math.random() - 0.5) * 1.6 : 0;
    this.ride = startingState(ROAD_START, LANE_CENTER + spread);
    this.rideSeconds = 0;
    this.rig.snapTo(poseOf(this.ride, this.input));
    this.show("ride");
  }

  leave(message = ""): void {
    this.roomCode = null;
    this.ride = startingState(MENU_START);
    this.events.emit("leave", message);
    this.show("menu");
  }

  /** Call after the rider changes how their bike looks. */
  rebuildBike(): void {
    this.bike.dispose();
    this.bike = this.createBike();
  }

  run(): void {
    this.rig.snapTo(poseOf(this.ride, this.input));
    this.show("menu");
    this.stage.renderer.setAnimationLoop(() => this.frame());
  }

  private createBike(): BikeView {
    const bike = new BikeView(this.models, this.profile.color, this.profile.name, false);
    this.stage.scene.add(bike.root);
    return bike;
  }

  private frame(): void {
    const now = performance.now();
    const frameSeconds = (now - this.lastFrame) / 1000;
    const seconds = Math.min(frameSeconds, MAX_CATCH_UP_SECONDS);
    this.lastFrame = now;

    if (this.isPlaying) this.input = this.controls.read(seconds);
    if (this.screen !== "pause") this.advance(seconds);
    this.placeCamera(seconds);
    const { ride, bike, stage } = this;
    const camera = stage.camera.position;
    this.world.update({
      camera, rearWheel: bike.rearWheelPosition(this.rearWheel), s: ride.s, speed: this.screen === "pause" ? 0 : ride.speed,
    }, seconds);
    this.atmosphere.update(camera, bike.root.position);
    for (const listener of this.frameListeners) listener(seconds, now);
    stage.render(frameSeconds);
  }

  private advance(seconds: number): void {
    const crashesBefore = this.ride.crashes;
    this.leftoverSeconds += seconds;
    while (this.leftoverSeconds >= STEP_SECONDS) {
      if (!this.isPlaying) this.input = autopilotInput(this.ride, this.road, MATIC, MENU_SPEED);
      this.ride = step(this.ride, this.input, this.road, MATIC);
      if (this.screen === "ride") this.rideSeconds += STEP_SECONDS;
      this.leftoverSeconds -= STEP_SECONDS;
    }
    if (this.screen === "ride" && this.ride.crashes > crashesBefore) this.events.emit("crash", undefined);
    if (!this.ride.finished) return;
    if (this.screen === "menu") this.ride = startingState(MENU_START);
    if (this.screen === "ride") this.show("finish");
  }

  private placeCamera(seconds: number): void {
    const { bike, road, rig, stage } = this;
    const pose = poseOf(this.ride, this.input);
    bike.update(pose, road, seconds, stage.camera.position);
    bike.root.updateWorldMatrix(true, true);
    bike.showFromCockpit(false);
    if (!this.cameraViews.some((view) => view(pose, seconds))) rig.follow(pose, road, seconds);
  }
}

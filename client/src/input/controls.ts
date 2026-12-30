import type { RideInput } from "../sim/ride/bike";
import { steerFromTilt } from "./tilt";

const FULL_STEER_PIXELS = 70;
const LEVER_PRESS_PER_SECOND = 2;
const LEVER_RELEASE_PER_SECOND = 6;
const KEY_STEER_PER_SECOND = 3.5;

type HeldControl = "throttle" | "frontBrake" | "rearBrake" | "horn" | "lift";

const KEY_CONTROLS: Record<string, HeldControl[]> = {
  ArrowUp: ["throttle"],
  KeyW: ["throttle"],
  ArrowDown: ["frontBrake", "rearBrake"],
  KeyS: ["frontBrake", "rearBrake"],
  Space: ["rearBrake"],
  KeyH: ["horn"],
  ShiftLeft: ["lift"],
};
const KEY_STEER: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

const approach = (value: number, target: number, change: number) =>
  value < target ? Math.min(value + change, target) : Math.max(value - change, target);

export class Controls {
  private readonly heldKeys = new Set<string>();
  private readonly heldPointers = new Map<number, HeldControl>();
  isTiltSteering = false;
  isStanding = false;
  private steerPad: HTMLElement | null = null;
  private tiltSteer = 0;
  private steerPointer: { id: number; startX: number; steer: number } | null = null;
  private readonly input: RideInput = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };

  constructor() {
    window.addEventListener("keydown", (event) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.code in KEY_CONTROLS || event.code in KEY_STEER) event.preventDefault();
      this.heldKeys.add(event.code);
    });
    window.addEventListener("keyup", ({ code }) => this.heldKeys.delete(code));
    window.addEventListener("deviceorientation", ({ beta, gamma }) => {
      if (beta !== null && gamma !== null) this.tiltSteer = steerFromTilt(beta, gamma, screen.orientation?.angle ?? 0);
    });
    window.addEventListener("blur", () => this.releaseAll());
  }

  bindButtons(buttons: Record<HeldControl, HTMLElement>): void {
    for (const [control, button] of Object.entries(buttons) as [HeldControl, HTMLElement][]) {
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.heldPointers.set(event.pointerId, control);
        button.classList.add("held");
      });
      const release = (event: PointerEvent) => {
        this.heldPointers.delete(event.pointerId);
        button.classList.remove("held");
      };
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
    }
  }

  bindSteerPad(steerPad: HTMLElement): void {
    this.steerPad = steerPad;
    steerPad.addEventListener("pointerdown", (event) => {
      if (this.steerPointer) return;
      event.preventDefault();
      steerPad.setPointerCapture(event.pointerId);
      this.steerPointer = { id: event.pointerId, startX: event.clientX, steer: 0 };
      this.showSteer(event.clientX - steerPad.getBoundingClientRect().left, 0);
    });
    steerPad.addEventListener("pointermove", (event) => {
      if (this.steerPointer?.id !== event.pointerId) return;
      const { startX } = this.steerPointer;
      const steer = Math.min(Math.max((event.clientX - startX) / FULL_STEER_PIXELS, -1), 1);
      this.steerPointer.steer = steer;
      this.showSteer(startX - steerPad.getBoundingClientRect().left, steer);
    });
    const releaseSteer = (event: PointerEvent) => {
      if (this.steerPointer?.id !== event.pointerId) return;
      this.steerPointer = null;
      steerPad.classList.remove("held");
    };
    steerPad.addEventListener("pointerup", releaseSteer);
    steerPad.addEventListener("pointercancel", releaseSteer);
  }

  get isHonking(): boolean {
    return this.isHeld("horn");
  }

  read(seconds: number): RideInput {
    const { input } = this;
    input.throttle = this.lever(input.throttle, this.isLiftTouched() ? "lift" : "throttle", 4, seconds);
    input.frontBrake = this.lever(input.frontBrake, "frontBrake", LEVER_PRESS_PER_SECOND, seconds);
    input.rearBrake = this.lever(input.rearBrake, "rearBrake", LEVER_PRESS_PER_SECOND, seconds);
    if (this.steerPointer) {
      const { steer } = this.steerPointer;
      input.steer = Math.sign(steer) * Math.abs(steer) ** 1.4;
    } else if (this.isTiltSteering) {
      input.steer = this.tiltSteer;
    } else {
      const target = [...this.heldKeys].reduce((sum, code) => sum + (KEY_STEER[code] ?? 0), 0);
      input.steer = approach(input.steer, Math.min(Math.max(target, -1), 1) * 0.8, KEY_STEER_PER_SECOND * seconds);
    }
    input.isLifting = this.isHeld("lift");
    input.isStanding = this.isStanding;
    return { ...input };
  }

  private lever(value: number, control: HeldControl, pressPerSecond: number, seconds: number): number {
    return this.isHeld(control)
      ? approach(value, 1, pressPerSecond * seconds)
      : approach(value, 0, LEVER_RELEASE_PER_SECOND * seconds);
  }

  /** One thumb cannot reach both buttons, so the lift button opens the throttle too. */
  private isLiftTouched(): boolean {
    return [...this.heldPointers.values()].includes("lift");
  }

  private isHeld(control: HeldControl): boolean {
    for (const held of this.heldPointers.values()) if (held === control) return true;
    for (const code of this.heldKeys) if (KEY_CONTROLS[code]?.includes(control)) return true;
    return false;
  }

  private releaseAll(): void {
    this.heldKeys.clear();
    this.heldPointers.clear();
    this.steerPointer = null;
    document.querySelectorAll(".held").forEach((element) => element.classList.remove("held"));
  }

  private showSteer(originX: number, steer: number): void {
    this.steerPad?.classList.add("held");
    this.steerPad?.style.setProperty("--origin", `${originX}px`);
    this.steerPad?.style.setProperty("--steer", `${steer * FULL_STEER_PIXELS}px`);
  }
}

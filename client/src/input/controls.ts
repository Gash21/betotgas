import type { RideInput } from "../sim/ride/bike";
import { SteerTouch } from "./steer-touch";
import { steerFromTilt } from "./tilt";

const LEVER_PRESS_PER_SECOND = 2;
const LEVER_RELEASE_PER_SECOND = 6;
const KEY_STEER_PER_SECOND = 3.5;

type HeldControl = "throttle" | "frontBrake" | "rearBrake" | "horn" | "lift" | "clutch";

const KEY_CONTROLS: Record<string, HeldControl[]> = {
  ArrowUp: ["throttle"],
  KeyW: ["throttle"],
  ArrowDown: ["frontBrake", "rearBrake"],
  KeyS: ["frontBrake", "rearBrake"],
  Space: ["rearBrake"],
  KeyH: ["horn"],
  ShiftLeft: ["lift", "clutch"],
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
  private steerTouch: SteerTouch | null = null;
  private buttons: Partial<Record<HeldControl, HTMLElement>> = {};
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
    // Heard on the window, because a control that is hidden while it is held never hears the finger lift.
    for (const end of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(end, ({ pointerId }) => this.release(pointerId), { capture: true });
    }
    for (const end of ["touchend", "touchcancel"] as const) {
      window.addEventListener(end, ({ touches }) => {
        if (touches.length === 0) this.releaseTouches();
      }, { capture: true, passive: true });
    }
  }

  bindButtons(buttons: Record<HeldControl, HTMLElement>): void {
    this.buttons = buttons;
    for (const [control, button] of Object.entries(buttons) as [HeldControl, HTMLElement][]) {
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        this.forgetLostTouches(event);
        this.heldPointers.set(event.pointerId, control);
        button.classList.add("held");
      });
    }
  }

  /** `arrows` steer when they are pressed. Anywhere else on the pad, a finger steers by sliding. */
  bindSteerPad(steerPad: HTMLElement, arrows: HTMLElement): void {
    this.steerPad = steerPad;
    steerPad.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.forgetLostTouches(event);
      const pad = steerPad.getBoundingClientRect();
      const box = arrows.getBoundingClientRect();
      const isOnArrows = event.target instanceof Node && arrows.contains(event.target);
      this.steerTouch = new SteerTouch(event.pointerId, event.clientX, isOnArrows ? box.left + box.width / 2 : null);
      steerPad.style.setProperty("--height", `${(isOnArrows ? box.top + box.height / 2 : event.clientY) - pad.top}px`);
      steerPad.classList.add("held");
      this.showSteer();
    });
    window.addEventListener("pointermove", (event) => {
      if (this.steerTouch?.pointerId !== event.pointerId) return;
      this.steerTouch.moveTo(event.clientX);
      this.showSteer();
    });
  }

  get isHonking(): boolean {
    return this.isHeld("horn");
  }

  read(seconds: number): RideInput {
    const { input } = this;
    input.throttle = this.lever(input.throttle, this.isLiftTouched() ? "lift" : "throttle", 4, seconds);
    input.frontBrake = this.lever(input.frontBrake, "frontBrake", LEVER_PRESS_PER_SECOND, seconds);
    input.rearBrake = this.lever(input.rearBrake, "rearBrake", LEVER_PRESS_PER_SECOND, seconds);
    if (this.steerTouch) {
      const { steer, steerPerSecond } = this.steerTouch;
      input.steer = approach(input.steer, Math.sign(steer) * Math.abs(steer) ** 1.4, steerPerSecond * seconds);
    } else if (this.isTiltSteering) {
      input.steer = this.tiltSteer;
    } else {
      const target = [...this.heldKeys].reduce((sum, code) => sum + (KEY_STEER[code] ?? 0), 0);
      input.steer = approach(input.steer, Math.min(Math.max(target, -1), 1) * 0.8, KEY_STEER_PER_SECOND * seconds);
    }
    input.isLifting = this.isHeld("lift");
    input.isClutchIn = this.isHeld("clutch");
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

  /** Lets go of every finger, for a screen without these controls. */
  releaseTouches(): void {
    for (const pointerId of [...this.heldPointers.keys()]) this.release(pointerId);
    if (this.steerTouch) this.release(this.steerTouch.pointerId);
  }

  private release(pointerId: number): void {
    const control = this.heldPointers.get(pointerId);
    this.heldPointers.delete(pointerId);
    if (control && ![...this.heldPointers.values()].includes(control)) this.buttons[control]?.classList.remove("held");
    if (this.steerTouch?.pointerId !== pointerId) return;
    this.steerTouch = null;
    this.steerPad?.classList.remove("held");
  }

  /** A primary touch is the only one on the glass, so any other that is still held was lost. */
  private forgetLostTouches({ isPrimary, pointerType }: PointerEvent): void {
    if (isPrimary && pointerType === "touch") this.releaseTouches();
  }

  private releaseAll(): void {
    this.heldKeys.clear();
    this.releaseTouches();
  }

  private showSteer(): void {
    if (!this.steerTouch || !this.steerPad) return;
    const { left } = this.steerPad.getBoundingClientRect();
    this.steerPad.style.setProperty("--origin", `${this.steerTouch.origin - left}px`);
    this.steerPad.style.setProperty("--steer", String(this.steerTouch.steer));
  }
}

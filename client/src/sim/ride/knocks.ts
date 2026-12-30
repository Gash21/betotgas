import type { Telemetry } from "./telemetry";

export type KnockKind = "gear" | "lever" | "bump" | "crash";

/** Something short that a rider hears and feels once. */
export interface Knock {
  kind: KnockKind;
  /** From 0 to 1. */
  strength: number;
}

type Felt = Pick<Telemetry, "gearPedal" | "clutch" | "frontBrake" | "rearBrake" | "frontJolt" | "rearJolt" | "isDown" | "speed">;

const GEAR_ENGAGES = 0.5;
const LEVER_MOVES = 0.05;
const LEVER_STRENGTH = 0.6;
const LEVER_RETURN_STRENGTH = 0.35;
const SMALLEST_BUMP = 0.12;
const HARD_CRASH_SPEED = 14;
const RESTING: Felt = { gearPedal: 0, clutch: 0, frontBrake: 0, rearBrake: 0, frontJolt: 0, rearJolt: 0, isDown: false, speed: 0 };

/** Finds the knocks between one reading of the bike and the next. */
export class Knocks {
  private last: Felt = RESTING;
  private readonly isRising = { frontJolt: false, rearJolt: false };

  read(now: Felt): Knock[] {
    const { last } = this;
    const found: Knock[] = [];
    if (Math.abs(now.gearPedal) >= GEAR_ENGAGES && Math.abs(last.gearPedal) < GEAR_ENGAGES) found.push({ kind: "gear", strength: 1 });

    const wasPulled = [last.clutch, last.frontBrake, last.rearBrake].map((pull) => pull > LEVER_MOVES);
    const isPulled = [now.clutch, now.frontBrake, now.rearBrake].map((pull) => pull > LEVER_MOVES);
    if (isPulled.some((pulled, lever) => pulled && !wasPulled[lever])) found.push({ kind: "lever", strength: LEVER_STRENGTH });
    else if (wasPulled.some((pulled, lever) => pulled && !isPulled[lever])) found.push({ kind: "lever", strength: LEVER_RETURN_STRENGTH });

    for (const wheel of ["frontJolt", "rearJolt"] as const) {
      const hasPeaked = this.isRising[wheel] && now[wheel] <= last[wheel];
      if (hasPeaked && last[wheel] >= SMALLEST_BUMP && !now.isDown) found.push({ kind: "bump", strength: last[wheel] });
      if (now[wheel] !== last[wheel]) this.isRising[wheel] = now[wheel] > last[wheel];
    }

    if (now.isDown && !last.isDown) found.push({ kind: "crash", strength: Math.min(0.4 + now.speed / HARD_CRASH_SPEED, 1) });
    this.last = { ...now };
    return found;
  }
}

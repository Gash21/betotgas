export interface Gesture {
  /** 0 is on the footrest, 1 has the left foot on the road. */
  footDown: number;
  /** 0 is on the grip, 1 has the right hand up. */
  wave: number;
  /** From -1 to 1, where the waving hand is from side to side. */
  waveSwing: number;
}

export interface Halt {
  speed: number;
  /** Share from 0 to 1. */
  throttle: number;
}

/** Metres per second. The gap keeps the foot from hopping at a walking pace. */
const FOOT_DOWN_BELOW = 0.8;
const FOOT_UP_ABOVE = 1.2;
const FOOT_DOWN_SECONDS = 0.35;
const FOOT_UP_SECONDS = 0.45;
const IN_USE = 0.02;
/** The rear brake holds a still bike, so the right hand is free even while the brakes are on. */
const STILL_BELOW = 0.05;
const WAVES_AFTER = 1.2;
const WAVE_LASTS = 2.4;
const WAVES_AGAIN_AFTER = 14;
const HAND_UP_SECONDS = 0.45;
const HAND_BACK_SECONDS = 0.35;
const HAND_TO_THROTTLE_SECONDS = 0.15;
const SWINGS_PER_SECOND = 1.6;

const approach = (value: number, target: number, change: number) =>
  value < target ? Math.min(value + change, target) : Math.max(value - change, target);

/** What a rider does at a standstill. It needs only what friends send too, so they do the same. */
export class Gestures {
  readonly shown: Gesture = { footDown: 0, wave: 0, waveSwing: 0 };
  private isFootDown = false;
  private restSeconds = 0;

  /** `isMoved` says that the bike is at a new place, so the foot is there at once. */
  update({ speed, throttle }: Halt, seconds: number, isMoved: boolean): void {
    const { shown } = this;
    this.isFootDown = speed < (this.isFootDown ? FOOT_UP_ABOVE : FOOT_DOWN_BELOW);
    const foot = this.isFootDown ? 1 : 0;
    shown.footDown = isMoved ? foot : approach(shown.footDown, foot, seconds / (foot ? FOOT_DOWN_SECONDS : FOOT_UP_SECONDS));

    const isPullingAway = throttle > IN_USE || !this.isFootDown;
    const isResting = !isPullingAway && speed < STILL_BELOW && shown.footDown === 1;
    this.restSeconds = isResting ? this.restSeconds + seconds : 0;
    const waved = (this.restSeconds % WAVES_AGAIN_AFTER) - WAVES_AFTER;
    if (waved >= 0 && waved < WAVE_LASTS) {
      shown.wave = approach(shown.wave, 1, seconds / HAND_UP_SECONDS);
      shown.waveSwing = Math.sin(waved * SWINGS_PER_SECOND * 2 * Math.PI);
      return;
    }
    shown.wave = approach(shown.wave, 0, seconds / (isPullingAway ? HAND_TO_THROTTLE_SECONDS : HAND_BACK_SECONDS));
  }
}

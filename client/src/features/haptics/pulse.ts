import type { Knock, KnockKind } from "../../sim/ride/knocks";

/** Milliseconds the phone shakes for the softest and the hardest knock. */
const PULSES: Record<KnockKind, readonly [softest: number, hardest: number]> = {
  lever: [6, 10],
  gear: [10, 18],
  bump: [12, 60],
  crash: [120, 280],
};

/** One pulse for all knocks of a frame, since a phone plays only the last one it is given. */
export function pulseFor(knocks: readonly Knock[]): number {
  return Math.max(0, ...knocks.map(({ kind, strength }) => {
    const [softest, hardest] = PULSES[kind];
    return Math.round(softest + (hardest - softest) * strength);
  }));
}

/** Keeps a short pulse from cutting off a longer one that still runs. */
export class Shaker {
  private endsAt = 0;

  constructor(private readonly vibrate: (milliseconds: number) => void) {}

  shake(knocks: readonly Knock[], now: number): void {
    const pulse = pulseFor(knocks);
    if (pulse === 0 || now + pulse <= this.endsAt) return;
    this.endsAt = now + pulse;
    this.vibrate(pulse);
  }
}

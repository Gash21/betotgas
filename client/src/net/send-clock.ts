/** How often a phone sends its ride. Friends date each state by counting these. */
export const SEND_INTERVAL_MS = 100;
/** Share of the difference with the real timer that is taken over at each send. */
const FOLLOW_SHARE = 0.1;

/** The even moments at which states count as sent, though a busy phone runs its timers late. */
export class SendClock {
  private moment = -Infinity;

  next(now: number): number {
    const expected = this.moment + SEND_INTERVAL_MS;
    const late = now - expected;
    this.moment = Math.abs(late) > SEND_INTERVAL_MS ? now : expected + late * FOLLOW_SHARE;
    return this.moment;
  }
}

interface Riding {
  s: number;
  d: number;
  heading: number;
  speed: number;
}

/** Where a rider who was somewhere at `seenAt` is at `moment`, both in milliseconds. */
export function placeAt({ s, d, heading, speed }: Riding, seenAt: number, moment: number): { s: number; d: number } {
  const seconds = Math.min(Math.max(moment - seenAt, -SEND_INTERVAL_MS), SEND_INTERVAL_MS) / 1000;
  return { s: s + speed * Math.cos(heading) * seconds, d: d + speed * Math.sin(heading) * seconds };
}

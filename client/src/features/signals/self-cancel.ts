export type SignalSide = "left" | "right";

const TURNING_LEAN = 0.2;
const UPRIGHT_LEAN = 0.06;

/** Switches a signal off once the bike has leaned into that turn and come up again. */
export class SelfCancel {
  side: SignalSide | null = null;
  private hasTurned = false;

  /** The same side again switches it off. */
  toggle(side: SignalSide): void {
    this.side = this.side === side ? null : side;
    this.hasTurned = false;
  }

  clear(): void {
    this.side = null;
  }

  /** `lean` is in radians, positive to the right. */
  update(lean: number): void {
    if (!this.side) return;
    const intoTurn = this.side === "right" ? lean : -lean;
    if (intoTurn > TURNING_LEAN) this.hasTurned = true;
    else if (this.hasTurned && intoTurn < UPRIGHT_LEAN) this.clear();
  }
}

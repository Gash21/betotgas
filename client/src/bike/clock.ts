const MINUTE_MS = 60_000;

/** The time as hours and minutes, such as 07:45. It writes a new text only when the minute changes. */
export class Clock {
  private minute = NaN;
  private text = "";

  read(now = Date.now()): string {
    const minute = Math.floor(now / MINUTE_MS);
    if (minute !== this.minute) {
      this.minute = minute;
      this.text = new Date(now).toTimeString().slice(0, 5);
    }
    return this.text;
  }
}

const SAME_TAP_MS = 500;

/** Browsers click only for the first finger, so a button would be dead while another finger holds the throttle. */
export function clickWithEveryFinger(): void {
  const pressed = new Map<number, HTMLButtonElement>();
  let clicked: { button: HTMLButtonElement; at: number } | null = null;
  const buttonAt = (event: Event) => (event.target instanceof Element ? event.target.closest("button") : null);

  document.addEventListener("pointerdown", (event) => {
    const button = buttonAt(event);
    if (!event.isPrimary && event.pointerType === "touch" && button) pressed.set(event.pointerId, button);
  });
  document.addEventListener("pointercancel", ({ pointerId }) => pressed.delete(pointerId));
  document.addEventListener("pointerup", (event) => {
    const button = pressed.get(event.pointerId);
    pressed.delete(event.pointerId);
    const under = document.elementFromPoint(event.clientX, event.clientY);
    if (!button || !under || !button.contains(under)) return;
    button.click();
    clicked = { button, at: event.timeStamp };
  });
  // Some browsers may still send their own click for the same tap.
  document.addEventListener("click", (event) => {
    if (!event.isTrusted || !clicked || buttonAt(event) !== clicked.button || event.timeStamp - clicked.at > SAME_TAP_MS) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, { capture: true });
}

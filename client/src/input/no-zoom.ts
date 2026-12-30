const CLICKED = "button, a, input, textarea, select, label, dialog";

/** Safari on iPhone ignores user-scalable=no, so every gesture that zooms is stopped here. */
export function preventZoom(): void {
  const stop = (event: Event) => {
    if (event.cancelable) event.preventDefault();
  };
  for (const gesture of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) {
    document.addEventListener(gesture, stop, { passive: false });
  }
  document.addEventListener("touchmove", (event) => {
    if (event.touches.length > 1) stop(event);
  }, { passive: false });
  // Stopping a touch also stops its click, so anything that waits for a click keeps it.
  document.addEventListener("touchstart", (event) => {
    const { target } = event;
    if (!(target instanceof Element) || document.body.dataset.screen !== "ride") return;
    if (target.closest("#controls") || !target.closest(CLICKED)) stop(event);
  }, { passive: false });
}

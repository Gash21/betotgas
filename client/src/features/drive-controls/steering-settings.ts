import { defineSetting } from "../../game/settings";
import { build, slots } from "../../game/shell";
import type { Controls } from "../../input/controls";
import { SENSITIVITIES, type Sensitivity } from "../../input/sensitivity";
import { needsTiltPermission, requestTilt } from "../../input/tilt";
import { nearestStraight, STRAIGHT_POSITIONS } from "./straight";

const FEEDBACK_MS = 1800;
const SENSITIVITY_LABELS: Record<Sensitivity, string> = { low: "kalem", medium: "biasa", high: "peka" };

const steering = defineSetting("steering", ["slide", "tilt"]);
const sensitivity = defineSetting("sensitivity", SENSITIVITIES);
const straight = defineSetting("tilt-straight", STRAIGHT_POSITIONS);

export function addSteeringSettings(controls: Controls, arrows: HTMLElement): void {
  const mode = build(`<button type="button" id="steer-mode"></button>`);
  const response = build(`<button type="button" id="sensitivity"></button>`);
  const straighten = build(`<button type="button" id="straighten">Lurusin setir</button>`);
  slots.settings.append(mode, response, straighten);

  const steerBy = (isTilt: boolean) => {
    controls.isTiltSteering = isTilt;
    arrows.hidden = isTilt;
    straighten.hidden = !isTilt;
    mode.textContent = isTilt ? "Belok: miringin HP" : "Belok: geser jari";
  };
  /** Must run inside a tap, or an iPhone refuses. */
  const tryTilt = async () => {
    const isAllowed = await requestTilt();
    steerBy(isAllowed);
    if (!isAllowed) mode.textContent = "Belok: sensor ditolak";
  };

  mode.addEventListener("click", async () => {
    if (controls.isTiltSteering) steerBy(false);
    else await tryTilt();
    steering.set(controls.isTiltSteering ? "tilt" : "slide");
  });
  const mustAskAgain = steering.value === "tilt" && needsTiltPermission();
  steerBy(steering.value === "tilt" && !mustAskAgain);
  // An iPhone forgets the permission when the page closes, so the first tap asks for it again.
  if (mustAskAgain) {
    document.addEventListener("click", ({ target }) => {
      if (target !== mode) void tryTilt();
    }, { once: true, capture: true });
  }

  response.addEventListener("click", () => {
    const next = { low: "medium", medium: "high", high: "low" } as const;
    sensitivity.set(next[sensitivity.value]);
  });
  sensitivity.watch((value) => {
    controls.sensitivity = value;
    response.textContent = `Setir: ${SENSITIVITY_LABELS[value]}`;
  });

  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  straighten.addEventListener("click", () => {
    if (controls.tilt !== null) straight.set(nearestStraight(controls.tilt));
    straighten.textContent = controls.tilt === null ? "Sensor belum kebaca" : "Sip, udah lurus";
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => (straighten.textContent = "Lurusin setir"), FEEDBACK_MS);
  });
  straight.watch((degrees) => (controls.straightTilt = Number(degrees)));
}

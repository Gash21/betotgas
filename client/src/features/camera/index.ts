import { Vector3 } from "three";
import "./style.css";
import type { Feature } from "../../game/feature";
import { build, icon, slots } from "../../game/shell";

const HANDLEBAR = `<path d="M2 9.5h4l2.5 3h7l2.5-3h4M12 12.5V16"/><path d="M8.5 20a3.5 3.5 0 0 1 7 0"/><path d="M5 9.5L4 5M19 9.5L20 5"/>`;

export default {
  mount(game) {
    const button = build(
      `<button type="button" id="camera" aria-label="Kamera kokpit" aria-pressed="false">${icon(HANDLEBAR)}</button>`,
    );
    slots.tools.append(button);
    const eye = new Vector3();
    let isCockpit = false;
    const toggle = () => {
      isCockpit = !isCockpit;
      button.setAttribute("aria-pressed", String(isCockpit));
    };
    button.addEventListener("click", toggle);
    game.onKey("KeyC", toggle);
    game.cameraViews.push((pose) => {
      if (!isCockpit || !game.isPlaying || pose.isFallen) return false;
      game.bike.showFromCockpit(true);
      game.rig.rideAlong(pose, game.bike.eyePosition(eye), game.road);
      return true;
    });
  },
} satisfies Feature;

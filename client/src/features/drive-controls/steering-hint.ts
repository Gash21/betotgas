import { defineSetting } from "../../game/settings";

const TOUCHES_TO_LEARN = 3;

const hint = defineSetting("steering-hint", ["shown", "learned"]);

/** Takes the arrows away for good once the rider has steered a few times. The pad keeps working. */
export function retireSteeringHint(pad: HTMLElement): void {
  let touches = 0;
  hint.watch((value) => pad.classList.toggle("is-learned", value === "learned"));
  pad.addEventListener("pointerdown", () => {
    if (hint.value === "shown" && ++touches >= TOUCHES_TO_LEARN) hint.set("learned");
  });
}

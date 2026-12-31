import type { Setting } from "./settings";
import { build, find } from "./shell";

export interface ChoiceRow<Value> {
  readonly root: HTMLElement;
  /** Marks the option in use, without choosing it. */
  show(value: Value): void;
}

/** A row of the settings screen with a button for each option. `choose` runs inside the tap. */
export function choiceRow<Value extends string>(
  label: string, options: readonly (readonly [Value, string])[], choose: (value: Value) => void,
): ChoiceRow<Value> {
  const root = build(`<div class="setting" role="group"><span class="setting-label"></span><div class="options"></div></div>`);
  root.setAttribute("aria-label", label);
  find(root, ".setting-label").textContent = label;
  const buttons = options.map(([value, text]) => {
    const button = build(`<button type="button"></button>`);
    button.textContent = text;
    button.addEventListener("click", () => choose(value));
    return [value, button] as const;
  });
  find(root, ".options").append(...buttons.map(([, button]) => button));
  return {
    root,
    show(shown) {
      for (const [value, button] of buttons) button.setAttribute("aria-pressed", String(value === shown));
    },
  };
}

/** The usual row, for a setting that can always be changed. */
export function settingRow<Value extends string>(label: string, setting: Setting<Value>, options: readonly (readonly [Value, string])[]): HTMLElement {
  const row = choiceRow(label, options, (value) => setting.set(value));
  setting.watch((value) => row.show(value));
  return row.root;
}

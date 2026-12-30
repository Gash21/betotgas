import "./style.css";
import type { Feature } from "../../game/feature";
import { build, icon, slots } from "../../game/shell";
import { SelfCancel, type SignalSide } from "./self-cancel";

const BUTTONS: readonly { side: SignalSide; label: string; key: string; arrow: string }[] = [
  { side: "left", label: "Sein kiri", key: "Comma", arrow: `<path d="M3 12l8-7v4h9v6h-9v4z"/>` },
  { side: "right", label: "Sein kanan", key: "Period", arrow: `<path d="M21 12l-8-7v4H4v6h9v4z"/>` },
];

export default {
  mount(game) {
    const signal = new SelfCancel();
    const buttons = BUTTONS.map(({ side, label, key, arrow }) => {
      const button = build(
        `<button type="button" id="signal-${side}" class="signal" aria-label="${label}" aria-pressed="false">${icon(arrow)}</button>`,
      );
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        signal.toggle(side);
      });
      game.onKey(key, () => signal.toggle(side));
      slots.controls.append(button);
      return { side, button };
    });
    game.events.on("crash", () => signal.clear());
    game.events.on("leave", () => signal.clear());
    game.onFrame(() => {
      signal.update(game.ride.lean);
      const { lights } = game.bike;
      const next = signal.side ?? "off";
      if (lights.signal === next) return;
      lights.signal = next;
      for (const { side, button } of buttons) button.setAttribute("aria-pressed", String(signal.side === side));
    });
  },
} satisfies Feature;

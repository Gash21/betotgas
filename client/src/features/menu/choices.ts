import type { Choice } from "../../content/rider-look";
import { build, find } from "../../game/shell";

interface Question {
  id: string;
  title: string;
  choices: readonly Choice[];
  /** The id of the choice that is on now. */
  current(): string;
  choose(id: string): void;
}

/** A row of names to pick one from. Call `refresh` when something else can have changed the choice. */
export function createChoices({ id: groupId, title, choices, current, choose }: Question): { element: HTMLElement; refresh(): void } {
  const element = build(`<fieldset class="choices"><legend></legend></fieldset>`);
  element.id = groupId;
  find(element, "legend").textContent = title;
  const radios = choices.map(({ id, name }) => {
    const label = build(`<label><input type="radio" /><span></span></label>`);
    const radio = find<HTMLInputElement>(label, "input");
    radio.name = groupId;
    radio.value = id;
    find(label, "span").textContent = name;
    radio.addEventListener("change", () => choose(id));
    element.append(label);
    return radio;
  });
  const refresh = () => {
    for (const radio of radios) radio.checked = radio.value === current();
  };
  refresh();
  return { element, refresh };
}

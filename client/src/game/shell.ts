const byId = (id: string) => document.getElementById(id)!;

/** Places a feature can add its own elements to. */
export const slots = {
  menu: byId("menu"),
  hud: byId("hud"),
  tools: byId("tools"),
  controls: byId("controls"),
  /** Shown inside the pause menu. */
  settings: Object.assign(document.createElement("div"), { id: "settings" }),
  screens: byId("screens"),
};

/** Turns one element of fixed markup into a node. Set names and other typed text with textContent instead. */
export function build<T extends HTMLElement = HTMLElement>(markup: string): T {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  return template.content.firstElementChild as T;
}

export const find = <T extends HTMLElement = HTMLElement>(parent: HTMLElement, selector: string) =>
  parent.querySelector<T>(selector)!;

export const icon = (paths: string) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

const NOTICE_MS = 3500;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export function showNotice(text: string, isSticky = false): void {
  const notice = byId("notice");
  notice.textContent = text;
  clearTimeout(noticeTimer);
  if (!isSticky) noticeTimer = setTimeout(() => (notice.textContent = ""), NOTICE_MS);
}

import type { Game } from "../../game/game";
import { normalizeRoomCode } from "../../net/room";

const ENTRY_SCRIPT = /<script[^>]*\ssrc="([^"]+)"/;

export const entryScriptOf = (page: string): string | null => ENTRY_SCRIPT.exec(page)?.[1] ?? null;

/** An installed game has no reload button, and a phone can keep it in memory for days. */
export function stayCurrent(game: Game): void {
  const runningScript = document.querySelector("script[src]")?.getAttribute("src");

  const loadNewVersion = async () => {
    try {
      // After a rollback the server calls the newer copy in the cache still valid, so skip the cache and replace it.
      const response = await fetch("/", { cache: "reload" });
      const newestScript = response.ok ? entryScriptOf(await response.text()) : null;
      if (newestScript && newestScript !== runningScript && game.screen === "menu") location.reload();
    } catch {
      // Without a connection the version in memory keeps working.
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && game.screen === "menu") void loadNewVersion();
  });
  game.events.on("leave", () => void loadNewVersion());

  // A room link that opens in the running game only changes the hash, and the menu reads the code while loading.
  window.addEventListener("hashchange", () => {
    if (game.screen === "menu" && normalizeRoomCode(location.hash)) location.reload();
  });
}

export interface BrowserState {
  isInstalled: boolean;
  /** The browser handed over an install prompt that has not been used yet. */
  hasPrompt: boolean;
  userAgent: string;
  touchPoints: number;
}

/** "prompt" opens the browser's own install dialog, "steps" explains the Share menu of an iPhone or iPad. */
export type Offer = "prompt" | "steps" | null;

export function offerFor({ isInstalled, hasPrompt, userAgent, touchPoints }: BrowserState): Offer {
  if (isInstalled) return null;
  if (hasPrompt) return "prompt";
  // An iPad calls itself a Mac, and no Mac has a touch screen.
  const isAppleTouch = /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && touchPoints > 1);
  // A page inside another app has no "Safari" in its name and cannot add an icon.
  return isAppleTouch && userAgent.includes("Safari/") ? "steps" : null;
}

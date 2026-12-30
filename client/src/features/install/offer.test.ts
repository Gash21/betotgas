import { expect, test } from "vitest";
import { offerFor, type BrowserState } from "./offer";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";

const offer = (state: Partial<BrowserState>) =>
  offerFor({ isInstalled: false, hasPrompt: false, userAgent: ANDROID, touchPoints: 5, ...state });

test("Android and desktop get a button only when the browser offers a prompt", () => {
  expect(offer({ hasPrompt: true })).toBe("prompt");
  expect(offer({ hasPrompt: false })).toBeNull();
  expect(offer({ hasPrompt: false, userAgent: MAC, touchPoints: 0 })).toBeNull();
});

test("iPhone and iPad browsers get the steps", () => {
  expect(offer({ userAgent: `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1` })).toBe("steps");
  expect(offer({ userAgent: `${IPHONE} CriOS/159.0.0.0 Mobile/15E148 Safari/604.1` })).toBe("steps");
  expect(offer({ userAgent: MAC, touchPoints: 5 })).toBe("steps");
});

test("a page inside another iPhone app gets no steps it cannot follow", () => {
  expect(offer({ userAgent: `${IPHONE} Mobile/15E148` })).toBeNull();
});

test("an installed game offers nothing", () => {
  expect(offer({ isInstalled: true, hasPrompt: true })).toBeNull();
  expect(offer({ isInstalled: true, userAgent: `${IPHONE} Mobile/15E148 Safari/604.1` })).toBeNull();
});

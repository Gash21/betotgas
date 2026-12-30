import { expect, test } from "vitest";
import { releaseLabel } from "./release-label";

test("a released build names its number, merge time in Jakarta and commit", () => {
  const label = releaseLabel({ number: "32", commit: "bd66dd6f00ba", mergedAt: "2026-12-30T16:20:00Z" });
  expect(label).toMatch(/^Versi 32 · 30 Des,? .*23[.:]20 WIB · bd66dd6$/);
});

test("a build outside the released image says so", () => {
  expect(releaseLabel({})).toBe("Versi uji");
  expect(releaseLabel({ number: "" })).toBe("Versi uji");
});

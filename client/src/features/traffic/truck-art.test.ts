import { expect, test } from "vitest";
import { STICKERS } from "./truck-art";

test("there are at least six different stickers, short enough to read while riding", () => {
  const texts = STICKERS.map(({ lines }) => lines.join(" "));
  expect(new Set(texts).size).toBe(STICKERS.length);
  expect(STICKERS.length).toBeGreaterThanOrEqual(6);
  for (const line of STICKERS.flatMap(({ lines }) => lines)) expect(line.length).toBeLessThanOrEqual(15);
});

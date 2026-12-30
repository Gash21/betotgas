import { describe, expect, it } from "vitest";
import { bankHeight } from "./terrain";

describe("bankHeight", () => {
  it("leaves the ground at the barrier smooth", () => {
    for (let s = 0; s < 1190; s += 7) {
      expect(bankHeight([], s, 5.8)).toBeCloseTo(-0.1);
      expect(bankHeight([], s, -5.8)).toBeCloseTo(-0.1);
    }
  });

  it("makes the cliff uneven along the road", () => {
    const heights = Array.from({ length: 100 }, (_, index) => bankHeight([], index * 5, 12));
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.4);
  });

  it("can put the cliff on the left and the valley on the right", () => {
    expect(bankHeight([], 50, -12, 1)).toBeGreaterThan(3);
    expect(bankHeight([], 50, 12, 0)).toBeCloseTo(-4);
  });

  it("keeps the ground flat where a building stands", () => {
    for (let d = 6; d <= 13; d++) expect(bankHeight([{ s: 100, side: 1 }], 100, d)).toBeCloseTo(-0.12);
  });
});

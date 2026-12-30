import { expect, test } from "vitest";
import { SelfCancel } from "./self-cancel";

test("a signal goes off after its own turn", () => {
  const signal = new SelfCancel();
  signal.toggle("right");
  for (const lean of [0, 0.1, 0.4, 0.15]) signal.update(lean);
  expect(signal.side).toBe("right");
  signal.update(0.02);
  expect(signal.side).toBeNull();
});

test("a turn to the other side leaves it on", () => {
  const signal = new SelfCancel();
  signal.toggle("right");
  for (const lean of [-0.4, 0]) signal.update(lean);
  expect(signal.side).toBe("right");
});

test("pressing again switches it off, and the other side takes over", () => {
  const signal = new SelfCancel();
  signal.toggle("left");
  signal.toggle("right");
  expect(signal.side).toBe("right");
  signal.toggle("right");
  expect(signal.side).toBeNull();
});

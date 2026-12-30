import { expect, test } from "vitest";
import { nextStep, type Gathering } from "./gathering";

const room: Gathering = {
  riders: [{ id: 2, name: "Budi" }, { id: 0, name: "Aris" }, { id: 1, name: "Sekar" }],
  ownId: 0, shares: new Map([[1, 1], [2, 1]]), riding: new Set(), isReady: true,
};

test("whoever has the first seat starts the ride, and the others wait for them", () => {
  expect(nextStep(room)).toMatchObject({ canStart: true, mustFollow: false });
  const waiting = nextStep({ ...room, ownId: 2 });
  expect(waiting).toMatchObject({ canStart: false, mustFollow: false });
  expect(waiting.text).toContain("Aris");
});

test("the next seat leads when the first rider leaves", () => {
  expect(nextStep({ ...room, riders: room.riders.filter(({ id }) => id !== 0), ownId: 1 }).canStart).toBe(true);
});

test("a rider who still downloads can not start, and is named to the one who can", () => {
  expect(nextStep({ ...room, isReady: false }).canStart).toBe(false);
  const step = nextStep({ ...room, shares: new Map([[1, 1], [2, 0.4]]) });
  expect(step.canStart).toBe(true);
  expect(step.text).toContain("Budi");
  expect(step.text).not.toContain("Sekar");
  expect(nextStep({ ...room, shares: new Map() }).text).toContain("2 rider");
});

test("a rider follows the others onto the road as soon as they are ready", () => {
  const riding = new Set([0]);
  expect(nextStep({ ...room, ownId: 2, riding, isReady: false }).mustFollow).toBe(false);
  expect(nextStep({ ...room, ownId: 2, riding }).mustFollow).toBe(true);
});

test("nothing starts without a connection", () => {
  expect(nextStep({ ...room, riders: [], ownId: null })).toMatchObject({ canStart: false, mustFollow: false });
});

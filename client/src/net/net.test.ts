import { expect, test } from "vitest";
import fixtures from "../../../docs/protocol-fixtures.json";
import { decodeSnapshot, encodeRideState, RideFlag, wheelieFlags, wheelieFromFlags, type NetworkRideState } from "./codec";
import { FriendMotion, isNewerSequence } from "./friend-motion";
import { createRoomCode, normalizeRoomCode } from "./room";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16)).buffer;
const riding = (sequence: number, s: number, speed = 10): NetworkRideState =>
  ({ flags: 0, sequence, s, d: 0, heading: 0, speed, lean: 0 });

test("the codec matches the shared fixtures", () => {
  const { hex, ...state } = fixtures.rideState;
  expect(toHex(encodeRideState(state))).toBe(hex);
  expect(decodeSnapshot(fromHex(fixtures.snapshot.hex))).toEqual([{ id: fixtures.snapshot.playerId, ...state }]);
});

test("a wheelie fits beside the other flags", () => {
  for (const radians of [0, 0.3, 0.7, 1.15]) {
    const flags = wheelieFlags(radians) | RideFlag.horn | RideFlag.standing;
    expect(flags).toBeLessThan(256);
    expect(Math.abs(wheelieFromFlags(flags) - radians)).toBeLessThan(0.18);
  }
  expect(wheelieFromFlags(RideFlag.brake | RideFlag.standing)).toBe(0);
});

test("damaged snapshots are ignored", () => {
  const good = fixtures.snapshot.hex;
  for (const hex of ["", "02", good.slice(0, -2), "01" + good.slice(2), "02ff" + good.slice(4)]) {
    expect(decodeSnapshot(hex ? fromHex(hex) : new ArrayBuffer(0))).toBeNull();
  }
});

test("sequence numbers wrap", () => {
  expect(isNewerSequence(2, 65535)).toBe(true);
  expect(isNewerSequence(65535, 2)).toBe(false);
  expect(isNewerSequence(5, 5)).toBe(false);
});

test("a friend keeps rolling between snapshots, then holds still", () => {
  const friend = new FriendMotion(riding(1, 100), 0, 1000);
  expect(friend.poseAt(100).s).toBeCloseTo(101);
  expect(friend.poseAt(700).s).toBeCloseTo(107);
  expect(friend.poseAt(5000).s).toBeCloseTo(107);
});

test("a small error is blended and a large one jumps", () => {
  const friend = new FriendMotion(riding(1, 100), 0, 1000);
  friend.receive(riding(2, 103), 100);
  expect(friend.poseAt(100).s).toBeCloseTo(101);
  expect(friend.poseAt(1100).s).toBeCloseTo(110, 1);
  friend.receive(riding(3, 400), 1100);
  expect(friend.poseAt(1100).s).toBe(400);
});

test("an older state is ignored", () => {
  const friend = new FriendMotion(riding(5, 100, 0), 0, 1000);
  friend.receive(riding(4, 90, 0), 50);
  expect(friend.poseAt(50).s).toBe(100);
});

test("room codes accept what people type", () => {
  expect(normalizeRoomCode(" abc 234 ")).toBe("ABC234");
  expect(normalizeRoomCode("ABC10O")).toBeNull();
  expect(normalizeRoomCode(createRoomCode())).not.toBeNull();
});

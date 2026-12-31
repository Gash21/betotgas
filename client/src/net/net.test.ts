import { expect, test } from "vitest";
import fixtures from "../../../docs/protocol-fixtures.json";
import { decodeSnapshot, encodeRideState, MAX_PLAYERS, RideFlag, type NetworkRideState } from "./codec";
import { FriendMotion, isNewerSequence } from "./friend-motion";
import { createRoomCode, normalizeRoomCode } from "./room";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16)).buffer;
const riding = (sequence: number, s: number, speed = 10): NetworkRideState =>
  ({ flags: 0, sequence, s, d: 0, heading: 0, speed, lean: 0, wheelie: 0, steer: 0, gesture: 0, engine: 0 });

test("the codec matches the shared fixtures", () => {
  const { hex, ...state } = fixtures.rideState;
  expect(toHex(encodeRideState(state))).toBe(hex);
  expect(decodeSnapshot(fromHex(fixtures.snapshot.hex))).toEqual([{ id: fixtures.snapshot.playerId, ...state }]);
});

test("a snapshot can hold a full room and no more", () => {
  const snapshotOf = (count: number) => {
    const [header, rider] = [fixtures.snapshot.hex.slice(4, 12), fixtures.snapshot.hex.slice(12)];
    return fromHex(`02${count.toString(16).padStart(2, "0")}${header}${rider.repeat(count)}`);
  };
  expect(MAX_PLAYERS).toBe(10);
  expect(decodeSnapshot(snapshotOf(MAX_PLAYERS))).toHaveLength(MAX_PLAYERS);
  expect(decodeSnapshot(snapshotOf(MAX_PLAYERS + 1))).toBeNull();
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

test("a friend who loses their connection while honking falls silent", () => {
  const friend = new FriendMotion({ ...riding(1, 100), flags: RideFlag.horn | RideFlag.crashed }, 0, 1000);
  expect(friend.poseAt(300).flags).toBe(RideFlag.horn | RideFlag.crashed);
  expect(friend.poseAt(5000).flags).toBe(RideFlag.crashed);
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
  test("keeps a friend on a fork at places past the end of the road", () => {
    const friend = new FriendMotion({ ...riding(1, 100_200, 10), flags: RideFlag.fork }, 0, 1000);
    expect(friend.poseAt(100).s).toBeCloseTo(100_201);
  });


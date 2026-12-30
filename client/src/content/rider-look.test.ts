import { expect, test } from "vitest";
import { OUTFITS } from "./catalog";
import { dressedAs, HELMETS } from "./rider-look";
import { WARDROBE } from "./wardrobe";

test("without a choice the rider wears the outfit as it comes", () => {
  for (const outfit of OUTFITS.all) {
    expect(dressedAs({ outfit: outfit.id, body: "", helmet: "" })).toMatchObject(outfit);
  }
});

test("a chosen body and helmet replace the ones of the outfit", () => {
  const worn = dressedAs({ outfit: "touring", body: "female", helmet: "adventure" });
  expect(worn).toMatchObject({ id: "touring", body: "female", helmet: "adventure" });
  expect([...WARDROBE.hair.keys()]).toContain(worn.hair);
  expect(dressedAs({ outfit: "adventure-f", body: "male", helmet: "" }).hair).toBeUndefined();
});

test("a friend with a choice from a newer version still gets dressed", () => {
  expect(dressedAs({ outfit: "touring", body: "robot", helmet: "jetpack" })).toMatchObject({ body: "male", helmet: "racing" });
});

test("every helmet has a name to show", () => {
  for (const { id, name } of HELMETS) expect(name, id).not.toBe(id);
});

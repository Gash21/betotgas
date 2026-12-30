import { expect, test } from "vitest";
import { OUTFITS } from "./catalog";
import { dressedAs, HELMETS } from "./rider-look";
import { WARDROBE } from "./wardrobe";

test("without a choice the rider wears the outfit as it comes", () => {
  for (const outfit of OUTFITS.all) {
    expect(dressedAs({ outfit: outfit.id, body: "", helmet: "", build: "" })).toMatchObject(outfit);
  }
});

test("a chosen body and helmet replace the ones of the outfit", () => {
  const worn = dressedAs({ outfit: "touring", body: "female", helmet: "adventure", build: "tall" });
  expect(worn).toMatchObject({ id: "touring", body: "female", helmet: "adventure", build: "tall" });
  expect([...WARDROBE.hair.keys()]).toContain(worn.hair);
  expect(dressedAs({ outfit: "adventure-f", body: "male", helmet: "", build: "" }).hair).toBeUndefined();
});

test("a friend with a choice from a newer version still gets dressed", () => {
  expect(dressedAs({ outfit: "touring", body: "robot", helmet: "jetpack", build: "giant" }))
    .toMatchObject({ body: "male", helmet: "racing", build: "typical" });
});

test("every helmet has a name to show", () => {
  for (const { id, name } of HELMETS) expect(name, id).not.toBe(id);
});

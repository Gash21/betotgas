import { expect, test } from "vitest";
import { profileFrom } from "./profile";

test("a profile saved before riders could choose a helmet still loads", () => {
  const profile = profileFrom({ name: "Aris", color: "#2a62b8", bike: "adventure", outfit: "classic", plate: "D 1" });
  expect(profile).toMatchObject({ name: "Aris", color: "#2a62b8", bike: "adventure", outfit: "classic", plate: "D 1" });
  expect([profile.body, profile.helmet, profile.build, profile.helmetColor, profile.visorColor]).toEqual(["", "", "", "", ""]);
});

test("a damaged choice is dropped, so the server does not refuse the rider", () => {
  const profile = profileFrom({
    color: "red", bike: 3, helmet: "../secret", build: { tall: true }, body: "female", helmetColor: "white", visorColor: "#c9962e",
  });
  expect(profile).toMatchObject({
    color: "#d8342b", bike: "matic", helmet: "", build: "", body: "female", helmetColor: "", visorColor: "#c9962e",
  });
});

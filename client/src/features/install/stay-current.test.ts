import { expect, test } from "vitest";
import { entryScriptOf } from "./stay-current";

test("the entry script names the version of a built page", () => {
  const page = `<link rel="modulepreload" href="/assets/three-1.js"><script type="module" crossorigin src="/assets/index-C4W73yck.js"></script>`;
  expect(entryScriptOf(page)).toBe("/assets/index-C4W73yck.js");
});

test("a page without a script, such as an error from a proxy, names no version", () => {
  expect(entryScriptOf("<h1>Bad gateway</h1>")).toBeNull();
});

import { expect, test } from "vitest";

/** The areas each area may import, besides itself. Keep it equal to the table in CLAUDE.md. */
const MAY_IMPORT: Record<string, readonly string[]> = {
  sim: [],
  content: ["sim"],
  input: ["sim"],
  audio: ["content", "sim"],
  net: ["content"],
  rider: ["content", "sim"],
  bike: ["rider", "content", "sim"],
  render: ["bike", "sim"],
  world: ["content", "sim"],
  game: ["audio", "bike", "content", "input", "net", "render", "rider", "sim", "world"],
  features: ["audio", "bike", "content", "game", "input", "net", "render", "rider", "sim", "world"],
};
const MUST_NOT_CONTAIN: Record<string, RegExp> = {
  sim: /from "three|Math\.random|performance\.now|Date\.now|new Date/,
  net: /\bdocument\./,
  audio: /\bdocument\./,
};

const sources = import.meta.glob<string>("./**/*.ts", { eager: true, query: "?raw", import: "default" });
const files = Object.entries(sources)
  .map(([path, text]) => ({ path: path.slice(2), text }))
  .filter(({ path }) => path.includes("/") && !path.endsWith(".test.ts"));

function importedPaths({ path, text }: { path: string; text: string }): string[] {
  const folder = `http://src/${path}`;
  return [...text.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map(([, target]) => new URL(target!, folder).pathname.slice(1));
}

/** A feature is its own area, so features/room and features/camera are kept apart. */
const ownArea = (path: string) => path.split("/").slice(0, path.startsWith("features/") ? 2 : 1).join("/");

test("every folder is a known area", () => {
  expect(files.length).toBeGreaterThan(30);
  for (const { path } of files) expect(Object.keys(MAY_IMPORT), path).toContain(path.split("/")[0]);
});

test("areas import only what they may", () => {
  const broken = files.flatMap((file) =>
    importedPaths(file)
      .filter((target) => ownArea(target) !== ownArea(file.path))
      .filter((target) => !MAY_IMPORT[file.path.split("/")[0]!]!.includes(target.split("/")[0]!))
      .map((target) => `${file.path} must not import ${target}`),
  );
  expect(broken).toEqual([]);
});

test("physics stays repeatable, and network and sound stay out of the page", () => {
  const broken = files.filter(({ path, text }) => MUST_NOT_CONTAIN[path.split("/")[0]!]?.test(text));
  expect(broken.map(({ path }) => path)).toEqual([]);
});

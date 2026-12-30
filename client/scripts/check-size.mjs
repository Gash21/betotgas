import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FIRST_LOAD_BYTES = 8_000_000;
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const bikes = fileURLToPath(new URL("../src/content/bikes", import.meta.url));
// Browsers that run the game read woff2, so the older woff copies are never downloaded.
const files = readdirSync(dist, { recursive: true })
  .filter((name) => !name.endsWith(".woff") && statSync(join(dist, name)).isFile())
  .map((name) => ({ name, kilobytes: Math.round(statSync(join(dist, name)).size / 1000) }))
  .sort((a, b) => b.kilobytes - a.kilobytes);
const sizeOf = (some) => some.reduce((sum, { kilobytes }) => sum + kilobytes, 0);

// A phone starts with one detailed bike and downloads the others when somebody rides them, so only the heaviest counts.
const filesOfBikes = readdirSync(bikes).map((file) => {
  const models = [...readFileSync(join(bikes, file), "utf8").matchAll(/models\/(\w+)\.glb/g)].map(([, model]) => model).filter((model) => !model.endsWith("_far"));
  return files.filter(({ name }) => models.some((model) => basename(name).startsWith(`${model}-`)));
}).sort((a, b) => sizeOf(b) - sizeOf(a));
const later = new Set(filesOfBikes.slice(1).flat());
const firstLoad = files.filter((file) => !later.has(file));

console.table(firstLoad.slice(0, 10));
console.log(`Other bikes are ${sizeOf([...later])} kB, downloaded when somebody rides them`);
console.log(`First load is ${sizeOf(firstLoad)} kB of ${MAX_FIRST_LOAD_BYTES / 1000} kB, before compression`);
if (sizeOf(firstLoad) * 1000 > MAX_FIRST_LOAD_BYTES) process.exit(1);

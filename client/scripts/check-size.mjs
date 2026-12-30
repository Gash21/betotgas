import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FIRST_LOAD_BYTES = 8_000_000;
const dist = fileURLToPath(new URL("../dist", import.meta.url));
// Browsers that run the game read woff2, so the older woff copies are never downloaded.
const files = readdirSync(dist, { recursive: true })
  .filter((name) => !name.endsWith(".woff") && statSync(join(dist, name)).isFile())
  .map((name) => ({ name, kilobytes: Math.round(statSync(join(dist, name)).size / 1000) }))
  .sort((a, b) => b.kilobytes - a.kilobytes);
const totalKilobytes = files.reduce((sum, { kilobytes }) => sum + kilobytes, 0);

console.table(files.slice(0, 10));
console.log(`First load is ${totalKilobytes} kB of ${MAX_FIRST_LOAD_BYTES / 1000} kB, before compression`);
if (totalKilobytes * 1000 > MAX_FIRST_LOAD_BYTES) process.exit(1);

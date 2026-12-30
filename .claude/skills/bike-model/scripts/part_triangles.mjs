import { readFileSync } from "node:fs";

const glb = readFileSync(process.argv[2]);
const { nodes, meshes, accessors } = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
const parts = nodes
  .filter(({ mesh }) => mesh !== undefined)
  .map(({ name, mesh }) => ({
    name,
    triangles: meshes[mesh].primitives.reduce((sum, { indices }) => sum + accessors[indices].count / 3, 0),
  }))
  .sort((a, b) => b.triangles - a.triangles);
console.table(parts);
console.log("total", parts.reduce((sum, { triangles }) => sum + triangles, 0));

import { mkdirSync, writeFileSync } from "node:fs";

const [id, from, to, firstMetre, metres] = process.argv.slice(2);
if (!metres) {
  console.error("Usage: npm run import-route -- <id> <lat,lon> <lat,lon> <first metre> <metres>");
  process.exit(1);
}
const FIRST = Number(firstMetre);
const LENGTH = Number(metres);
const HEADERS = { "User-Agent": "touring-route-import/1.0" };

const LINE_SMOOTHING = 7;
const SEGMENT = 10;
const TIGHTEST_RADIUS = 22;
const STRAIGHT_RADIUS = 1500;
const HEIGHT_SPACING = 100;
const STEEPEST = 0.14;
const BANK_DISTANCE = 45;
const LOCATIONS_PER_REQUEST = 100;
const REQUEST_GAP_MS = 1100;

async function readJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...HEADERS, ...options.headers } });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
  return response.json();
}

function gaussian(values, sigma) {
  const reach = Math.ceil(sigma * 3);
  return values.map((_, index) => {
    let sum = 0;
    let weightSum = 0;
    for (let shift = -reach; shift <= reach; shift++) {
      const value = values[Math.min(Math.max(index + shift, 0), values.length - 1)];
      const weight = Math.exp(-((shift / sigma) ** 2) / 2);
      sum += weight * value;
      weightSum += weight;
    }
    return sum / weightSum;
  });
}

/** One point for each metre along the line. */
function everyMetre(points) {
  const line = [points[0]];
  let walked = 0;
  let next = 1;
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    for (; next <= walked + step; next++) {
      const share = (next - walked) / step;
      line.push({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
    }
    walked += step;
  }
  return line;
}

function segmentsOf(line) {
  const headingAt = (s) => {
    const a = line[Math.max(s - 2, 0)];
    const b = line[Math.min(s + 2, line.length - 1)];
    return Math.atan2(b.x - a.x, b.y - a.y);
  };
  const segments = [];
  let heading = headingAt(0);
  for (let s = SEGMENT; s <= LENGTH; s += SEGMENT) {
    const wanted = headingAt(s) - heading;
    const turn = Math.atan2(Math.sin(wanted), Math.cos(wanted));
    const radius = SEGMENT / turn;
    const kept = Math.abs(radius) > STRAIGHT_RADIUS ? 0 : Math.sign(radius) * Math.max(Math.abs(radius), TIGHTEST_RADIUS);
    const rounded = Math.round(kept);
    heading += rounded ? SEGMENT / rounded : 0;
    const last = segments.at(-1);
    if (last && last[1] === rounded) last[0] += SEGMENT;
    else segments.push([SEGMENT, rounded]);
  }
  return segments;
}

async function heightsAt(places) {
  const heights = [];
  for (let start = 0; start < places.length; start += LOCATIONS_PER_REQUEST) {
    if (start > 0) await new Promise((done) => setTimeout(done, REQUEST_GAP_MS));
    const locations = places.slice(start, start + LOCATIONS_PER_REQUEST).map(({ lat, lon }) => `${lat.toFixed(6)},${lon.toFixed(6)}`);
    const { results } = await readJson("https://api.opentopodata.org/v1/srtm30m", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locations: locations.join("|") }),
    });
    heights.push(...results.map(({ elevation }) => elevation));
  }
  return heights;
}

function banksOf(left, right) {
  const kindOf = (rises, index) => {
    const nearby = rises.slice(Math.max(index - 1, 0), index + 2);
    return nearby.reduce((sum, rise) => sum + rise, 0) > 0 ? "cliff" : "valley";
  };
  const banks = [];
  left.forEach((_, index) => {
    const bank = { start: index * HEIGHT_SPACING, left: kindOf(left, index), right: kindOf(right, index) };
    const last = banks.at(-1);
    if (last?.left !== bank.left || last.right !== bank.right) banks.push(bank);
  });
  return banks;
}

const lonLat = (place) => place.split(",").reverse().join(",");
const { routes } = await readJson(
  `https://router.project-osrm.org/route/v1/driving/${lonLat(from)};${lonLat(to)}?overview=full&geometries=geojson`,
);
const [origin] = routes[0].geometry.coordinates;
const metresPerLat = 110_540;
const metresPerLon = 111_320 * Math.cos((origin[1] * Math.PI) / 180);
const raw = everyMetre(routes[0].geometry.coordinates.map(([lon, lat]) => ({
  x: (lon - origin[0]) * metresPerLon, y: (lat - origin[1]) * metresPerLat,
})));
if (raw.length < FIRST + LENGTH) throw new Error(`the road is only ${raw.length} m long`);
const smoothX = gaussian(raw.map(({ x }) => x), LINE_SMOOTHING);
const smoothY = gaussian(raw.map(({ y }) => y), LINE_SMOOTHING);
const line = everyMetre(smoothX.map((x, index) => ({ x, y: smoothY[index] })).slice(FIRST)).slice(0, LENGTH + 1);

const stations = [];
for (let s = 0; s <= LENGTH; s += HEIGHT_SPACING) {
  const a = line[Math.max(s - 15, 0)];
  const b = line[Math.min(s + 15, line.length - 1)];
  const reach = Math.hypot(b.x - a.x, b.y - a.y);
  const across = { x: (b.y - a.y) / reach, y: -(b.x - a.x) / reach };
  for (const d of [0, -BANK_DISTANCE, BANK_DISTANCE]) {
    const { x, y } = line[Math.min(s, line.length - 1)];
    stations.push({
      lat: origin[1] + (y + across.y * d) / metresPerLat, lon: origin[0] + (x + across.x * d) / metresPerLon,
    });
  }
}
const measured = await heightsAt(stations);
const pick = (offset) => measured.filter((_, index) => index % 3 === offset);
const [centre, left, right] = [pick(0), pick(1), pick(2)];

const smoothed = gaussian(centre, 1);
const heights = [0];
for (let index = 1; index < smoothed.length; index++) {
  const rise = smoothed[index] - smoothed[index - 1];
  const limit = STEEPEST * HEIGHT_SPACING;
  heights.push(Number((heights.at(-1) + Math.min(Math.max(rise, -limit), limit)).toFixed(1)));
}

const banks = banksOf(left.map((height, index) => height - centre[index]), right.map((height, index) => height - centre[index]));
const rows = (items, perRow) => {
  const lines = [];
  for (let index = 0; index < items.length; index += perRow) lines.push(`    ${items.slice(index, index + perRow).join(", ")},`);
  return lines.join("\n");
};

const folder = new URL("../src/content/routes/shapes/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL(`${id}.ts`, folder), `import type { RouteSpec } from "../../../sim/road/route";

/** Made by \`npm run import-route\`. Shape: © OpenStreetMap contributors, ODbL 1.0. Heights: NASA SRTM. */
export default {
  segments: [
${rows(segmentsOf(line).map(([length, radius]) => `[${length}, ${radius}]`), 10)}
  ],
  slope: {
    spacing: ${HEIGHT_SPACING},
    heights: [
${rows(heights, 14).replaceAll("    ", "      ")}
    ],
  },
  banks: [
${rows(banks.map((bank) => `{ start: ${bank.start}, left: "${bank.left}", right: "${bank.right}" }`), 2)}
  ],
} satisfies Pick<RouteSpec, "segments" | "slope" | "banks">;
`);
const [first, last] = [stations[0], stations.at(-3)].map(({ lat, lon }) => `${lat.toFixed(5)},${lon.toFixed(5)}`);
console.log(`${id}: ${LENGTH} m from ${first} to ${last}, ${Math.min(...centre)} to ${Math.max(...centre)} m above the sea`);

// Builds the road network the whole demo drives on, from OpenStreetMap (Overpass) downloads.
// Usage: node scripts/make-roads.mjs wide.json local.json   ->   src/data/roads.json
// Data © OpenStreetMap contributors, ODbL. One map unit = 12 m; x = east, z = south.
import assert from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const UNIT = 12;
const LAT = 53.47925, LON = -2.24425; // same centre as public/map/manchester.json
const PLACES = [
  ["station", "Manchester Piccadilly Station", "City centre", 53.47722, -2.23014],
  ["airport", "Manchester Airport (Terminal 2)", "Airport", 53.3667, -2.27947],
  ["victoria", "Manchester Victoria Station", "City centre", 53.48797, -2.24248],
  ["oxford", "Oxford Road Station", "City centre", 53.47378, -2.24228],
  ["park", "Piccadilly Gardens", "City centre", 53.48027, -2.237],
  ["market", "Manchester Arndale", "City centre", 53.48354, -2.24116],
  ["townhall", "Manchester Town Hall", "City centre", 53.47926, -2.24413],
  ["museum", "Science and Industry Museum", "Castlefield", 53.47716, -2.2558],
  ["tower", "Beetham Tower", "Deansgate", 53.47539, -2.25056],
  ["university", "University of Manchester", "Oxford Road", 53.46539, -2.23336],
  ["hospital", "Manchester Royal Infirmary", "Oxford Road", 53.46293, -2.22617],
  ["stadium", "Old Trafford Stadium", "Trafford", 53.46313, -2.29139],
  ["lowry", "The Lowry, Salford Quays", "Salford", 53.47082, -2.29609],
  ["etihad", "Etihad Stadium", "East Manchester", 53.48314, -2.2004],
];
// Where the eight demo drivers begin (indexes into PLACES).
const STARTS = [3, 9, 7, 0, 5, 12, 6, 11];
const MPH = { motorway: 60, trunk: 30, primary: 22, secondary: 20, tertiary: 18, unclassified: 14, residential: 12, living_street: 6 };
const TOLERANCE = 9; // metres a bend may be straightened by

const project = ({ lat, lon }) => [((lon - LON) * 111320 * Math.cos((LAT * Math.PI) / 180)) / UNIT, (-(lat - LAT) * 110574) / UNIT];

const ways = new Map();
for (const file of process.argv.slice(2))
  for (const e of JSON.parse(readFileSync(file, "utf8")).elements) if (e.type === "way" && e.geometry) ways.set(e.id, e);

const usable = [...ways.values()].filter((w) => {
  const t = w.tags ?? {};
  return MPH[t.highway?.replace("_link", "")] && t.area !== "yes" && ![t.access, t.motor_vehicle, t.vehicle].some((v) => v === "no" || v === "private");
});

// A vertex matters if roads meet there, a road ends there, or the road bends there.
const uses = new Map();
for (const w of usable) w.nodes.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1)));

function bends(points, from, to, keep) {
  const [ax, az] = points[from], [bx, bz] = points[to], len = Math.hypot(bx - ax, bz - az) || 1;
  let worst = 0, at = -1;
  for (let i = from + 1; i < to; i++) {
    const d = Math.abs((bx - ax) * (az - points[i][1]) - (ax - points[i][0]) * (bz - az)) / len;
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst * UNIT > TOLERANCE) { keep.add(at); bends(points, from, at, keep); bends(points, at, to, keep); }
}

const index = new Map(), xy = [], out = [], into = [], drawn = new Map();
const nodeFor = (osm, point) => {
  if (!index.has(osm)) { index.set(osm, xy.length); xy.push(point); out.push([]); into.push([]); }
  return index.get(osm);
};
for (const w of usable) {
  const t = w.tags, kind = t.highway.replace("_link", ""), points = w.geometry.map(project);
  const keep = new Set(points.map((_, i) => i).filter((i) => uses.get(w.nodes[i]) > 1));
  keep.add(0).add(points.length - 1);
  const fixed = [...keep].sort((a, b) => a - b);
  for (let i = 1; i < fixed.length; i++) bends(points, fixed[i - 1], fixed[i], keep);
  const path = [...keep].sort((a, b) => a - b);
  const oneway = t.oneway === "-1" ? -1 : t.oneway === "yes" || t.junction === "roundabout" || (kind === "motorway" && t.oneway !== "no") ? 1 : 0;
  for (let i = 1; i < path.length; i++) {
    const a = nodeFor(w.nodes[path[i - 1]], points[path[i - 1]]), b = nodeFor(w.nodes[path[i]], points[path[i]]);
    if (a === b) continue;
    const seconds = (Math.hypot(xy[b][0] - xy[a][0], xy[b][1] - xy[a][1]) * UNIT) / (MPH[kind] * 0.447);
    const link = (from, to) => { out[from].push([to, seconds]); into[to].push([from, seconds]); };
    if (oneway >= 0) link(a, b);
    if (oneway <= 0) link(b, a);
    drawn.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b, MPH[kind] >= 18 ? 1 : 0]);
  }
}

// Keep the largest part where you can drive from anywhere to anywhere, so one-way streets strand nobody.
function strongest() {
  const order = [], seen = new Uint8Array(xy.length), part = new Int32Array(xy.length).fill(-1), sizes = [];
  for (let s = 0; s < xy.length; s++) {
    if (seen[s]) continue;
    const stack = [[s, 0]];
    seen[s] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1], next = out[top[0]][top[1]++];
      if (!next) { order.push(top[0]); stack.pop(); }
      else if (!seen[next[0]]) { seen[next[0]] = 1; stack.push([next[0], 0]); }
    }
  }
  for (let i = order.length - 1; i >= 0; i--) {
    if (part[order[i]] >= 0) continue;
    const id = sizes.length, stack = [order[i]];
    part[order[i]] = id;
    sizes.push(0);
    while (stack.length) {
      const n = stack.pop();
      sizes[id]++;
      for (const [m] of into[n]) if (part[m] < 0) { part[m] = id; stack.push(m); }
    }
  }
  const best = sizes.indexOf(Math.max(...sizes));
  return xy.map((_, i) => part[i] === best);
}
const good = strongest();
const renumber = new Map();
good.forEach((ok, i) => ok && renumber.set(i, renumber.size));
const nodes = [...renumber.keys()].map((i) => xy[i]);

const places = PLACES.map(([id, name, area, lat, lon]) => {
  const [x, z] = project({ lat, lon });
  let node = 0, best = Infinity;
  nodes.forEach(([nx, nz], i) => { const d = Math.hypot(nx - x, nz - z); if (d < best) [node, best] = [i, d]; });
  console.log(`${id.padEnd(11)} road is ${Math.round(best * UNIT)} m away`);
  assert(best * UNIT < 450, `${id} is too far from a road`);
  return { id, name, area, node };
});

// For every place: the next junction to take from anywhere (Dijkstra run backwards from the place).
function towards(target) {
  const best = new Float64Array(xy.length).fill(Infinity), next = new Int32Array(xy.length).fill(-1);
  const heap = [[0, target]];
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i && heap[(i - 1) >> 1][0] > item[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  best[target] = 0;
  while (heap.length) {
    const [d, n] = pop();
    if (d > best[n]) continue;
    for (const [from, seconds] of into[n]) if (good[from] && d + seconds < best[from]) { best[from] = d + seconds; next[from] = n; push([best[from], from]); }
  }
  return next;
}
const back = [...renumber.keys()];
const next = places.map((p) => {
  const table = towards(back[p.node]);
  return back.map((old) => (table[old] < 0 ? -1 : renumber.get(table[old])));
});

const edges = [...drawn.values()].filter(([a, b]) => good[a] && good[b]).map(([a, b, major]) => [renumber.get(a), renumber.get(b), major]);
// Stored as one character per junction: which of its neighbours to drive to. Far smaller than node numbers.
const around = nodes.map(() => []);
for (const [a, b] of edges) { around[a].push(b); around[b].push(a); }
const hops = next.map((table) => table.map((to, from) => {
  if (to < 0) return ".";
  const i = around[from].indexOf(to);
  assert(i >= 0 && i < 36, "next hop must be a neighbour");
  return i.toString(36);
}).join(""));
mkdirSync("src/data", { recursive: true });
writeFileSync("src/data/roads.json", JSON.stringify({ unit: UNIT, xy: nodes.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]), edges: edges.flat(), places, hops, starts: STARTS.map((i) => places[i].node) }));
console.log({ nodes: nodes.length, dropped: xy.length - nodes.length, edges: edges.length });

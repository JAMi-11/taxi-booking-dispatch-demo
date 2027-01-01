// Turns one OpenStreetMap (Overpass) download into the small map the home page draws.
// Usage: node scripts/make-map.mjs overpass.json   ->   public/map/manchester.json
// Data © OpenStreetMap contributors, ODbL. Metres from the centre: x = east, z = south.
import assert from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const LAT = 53.47925, LON = -2.24425;
const FROM = [53.4764, -2.2497], TO = [53.4818, -2.2365]; // demo trip across the centre
const WIDTH = { trunk: 12, primary: 11, secondary: 10, tertiary: 9, unclassified: 7, residential: 7, living_street: 6, service: 4, pedestrian: 6 };
const DRIVE = /^(trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$/;

const { elements } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const xz = ({ lat, lon }) => [(lon - LON) * 111320 * Math.cos((LAT * Math.PI) / 180), -(lat - LAT) * 110574];
const flat = (pts) => pts.flatMap((p) => p.map((v) => Math.round(v * 10) / 10));
const same = (a, b) => a.lat === b.lat && a.lon === b.lon;

// A relation's outer boundary can be split over several ways; join them end to end.
function rings(rel) {
  const left = rel.members.filter((m) => m.role === "outer" && m.geometry).map((m) => [...m.geometry]);
  const out = [];
  while (left.length) {
    const ring = left.pop();
    for (let joined = true; joined && !same(ring[0], ring.at(-1)); ) {
      joined = false;
      for (let i = 0; i < left.length; i++) {
        const w = left[i], end = ring.at(-1);
        if (same(w[0], end)) ring.push(...w.slice(1));
        else if (same(w.at(-1), end)) ring.push(...w.reverse().slice(1));
        else continue;
        left.splice(i, 1);
        joined = true;
        break;
      }
    }
    if (ring.length > 3 && same(ring[0], ring.at(-1))) out.push(ring);
  }
  return out;
}

// Sheds and pocket gardens are too small to see and only make the file heavier.
const area = (pts) => Math.abs(pts.reduce((sum, [x, z], i) => sum + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * z, 0)) / 2;
const buildings = [], roads = [], water = [], rivers = [], parks = [];
const graph = new Map(), places = new Map();
let seed = 7;
const vary = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

for (const e of elements) {
  const t = e.tags ?? {};
  const shapes = e.type === "relation" ? rings(e) : e.geometry ? [e.geometry] : [];
  for (const g of shapes) {
    const pts = g.map(xz), closed = same(g[0], g.at(-1));
    if (t.building && closed && t.location !== "underground" && area(pts) > 90) {
      const h = parseFloat(t.height) || parseFloat(t["building:levels"]) * 3.2 || 9 + vary() * 9;
      buildings.push([Math.round(h), ...flat(pts.slice(0, -1))]);
    } else if (t.natural === "water" && closed) water.push(flat(pts.slice(0, -1)));
    else if (t.waterway && !t.tunnel) rivers.push(flat(pts));
    else if (t.leisure && closed && area(pts) > 600) parks.push(flat(pts.slice(0, -1)));
    else if (t.highway && !t.tunnel && t.area !== "yes") {
      const kind = t.highway.replace("_link", "");
      if (!WIDTH[kind]) continue;
      roads.push([WIDTH[kind], ...flat(pts)]);
      if (!DRIVE.test(t.highway) || [t.access, t.motor_vehicle, t.vehicle].some((v) => v === "no" || v === "private")) continue;
      const oneway = t.oneway === "yes" || t.junction === "roundabout" ? 1 : t.oneway === "-1" ? -1 : 0;
      const keys = g.map((p) => `${p.lat},${p.lon}`);
      keys.forEach((k, i) => places.set(k, pts[i]));
      for (let i = 1; i < keys.length; i++) {
        const [a, b] = [keys[i - 1], keys[i]], d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const add = (from, to) => (graph.get(from) ?? graph.set(from, []).get(from)).push({ to, d, oneway: oneway !== 0, name: t.name });
        if (oneway >= 0) add(a, b);
        if (oneway <= 0) add(b, a);
      }
    }
  }
}

// Shortest legal drive between two points (Dijkstra; the graph is small enough for a linear queue).
function shortest(from, to) {
  const best = new Map([[from, 0]]), back = new Map(), open = new Set([from]);
  while (open.size) {
    let here;
    for (const k of open) if (here === undefined || best.get(k) < best.get(here)) here = k;
    open.delete(here);
    if (here === to) break;
    for (const edge of graph.get(here) ?? []) {
      const d = best.get(here) + edge.d;
      if (d < (best.get(edge.to) ?? Infinity)) {
        best.set(edge.to, d);
        back.set(edge.to, { from: here, edge });
        open.add(edge.to);
      }
    }
  }
  if (!back.has(to)) return null;
  const steps = [];
  for (let k = to; k !== from; k = back.get(k).from) steps.unshift({ ...back.get(k), to: k });
  return steps;
}

const near = (target) => {
  const p = xz({ lat: target[0], lon: target[1] });
  return [...graph.keys()].sort((a, b) => Math.hypot(places.get(a)[0] - p[0], places.get(a)[1] - p[1]) - Math.hypot(places.get(b)[0] - p[0], places.get(b)[1] - p[1]));
};
let steps = null;
for (const a of near(FROM).slice(0, 25)) {
  for (const b of near(TO).slice(0, 5)) if ((steps = shortest(a, b))) break;
  if (steps) break;
}
assert(steps, "no drivable route found");

// The UK drives on the left: two-way streets are offset to the left of travel.
const line = [places.get(steps[0].from), ...steps.map((s) => places.get(s.to))];
const route = line.map((p, i) => {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const off = steps[Math.min(i, steps.length - 1)].edge.oneway ? 0 : 2.2;
  return [p[0] + ((b[1] - a[1]) / len) * off, p[1] - ((b[0] - a[0]) / len) * off];
});

const metres = Math.round(steps.reduce((s, x) => s + x.edge.d, 0));
assert(metres > 600 && metres < 4000, `odd route length ${metres}`);
const streets = [...new Set(steps.map((s) => s.edge.name).filter(Boolean))];

mkdirSync("public/map", { recursive: true });
writeFileSync("public/map/manchester.json", JSON.stringify({ buildings, roads, water, rivers, parks, route: flat(route), metres }));
console.log({ buildings: buildings.length, roads: roads.length, water: water.length, rivers: rivers.length, parks: parks.length, metres, streets });

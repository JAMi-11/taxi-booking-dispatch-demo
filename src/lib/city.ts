// Real Manchester roads and landmarks (OpenStreetMap, ODbL), used by fares, routing, both maps and car movement.
// Built by scripts/make-roads.mjs. One unit is 12 m; x = east, z = south.
import data from "../data/roads.json" with { type: "json" };

export type Pt = { x: number; z: number };

export const UNIT_METRES = data.unit;
export const MILES_PER_UNIT = data.unit / 1609.34;

export const NODES: Pt[] = [];
for (let i = 0; i < data.xy.length; i += 2) NODES.push({ x: data.xy[i], z: data.xy[i + 1] });

/** Road pieces as [from, to, isMainRoad]. */
export const EDGES: [number, number, number][] = [];
const AROUND: number[][] = NODES.map(() => []);
for (let i = 0; i < data.edges.length; i += 3) {
  const [a, b, main] = data.edges.slice(i, i + 3);
  EDGES.push([a, b, main]);
  AROUND[a].push(b);
  AROUND[b].push(a);
}

export type Place = { id: string; name: string; node: number; area: string };
export const PLACES: Place[] = data.places;
export const place = (pid: string) => PLACES.find((p) => p.id === pid);
/** Where the demo drivers begin. */
export const START: number[] = data.starts;

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

const TOWARDS = new Map(PLACES.map((p, i) => [p.node, data.hops[i]]));

/** The quickest legal drive to a landmark. The turns are worked out in advance, so this only follows them. */
export function route(from: number, to: number): number[] {
  const hops = TOWARDS.get(to);
  if (!hops) throw new Error(`${to} is not a landmark`);
  const path = [from];
  for (let n = from; n !== to; ) {
    const next = AROUND[n][parseInt(hops[n], 36)];
    if (next === undefined || path.length > NODES.length) throw new Error(`no road from ${from} to ${to}`);
    path.push((n = next));
  }
  return path;
}

export const length = (path: number[]) => path.slice(1).reduce((sum, n, i) => sum + dist(NODES[path[i]], NODES[n]), 0);

/** Point and heading a fraction t (0..1) of the way along a path. */
export function along(path: number[], t: number): Pt & { angle: number; node: number } {
  let left = Math.min(1, Math.max(0, t)) * length(path);
  for (let i = 1; i < path.length; i++) {
    const a = NODES[path[i - 1]], b = NODES[path[i]], d = dist(a, b);
    if (left <= d || i === path.length - 1) {
      const k = d ? Math.min(1, left / d) : 0;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, angle: Math.atan2(b.x - a.x, b.z - a.z), node: path[k < 0.5 ? i - 1 : i] };
    }
    left -= d;
  }
  return { ...NODES[path[0]], angle: 0, node: path[0] };
}

// Which part of the city a map should show: the trip if there is one, otherwise the centre (plus any cars).
import { NODES, place, type Pt } from "../lib/city";

const CENTRE: Pt[] = [{ x: -90, z: -70 }, { x: 70, z: 75 }];

export function bounds(path?: number[], pickup?: string, dropoff?: string, cars: Pt[] = []) {
  const ends = [pickup, dropoff].flatMap((id) => (id ? [NODES[place(id)!.node]] : []));
  const trip = [...(path ?? []).map((n) => NODES[n]), ...ends];
  // A car far out on the airport road must not shrink the whole city for everyone else.
  const points = trip.length > 1 ? trip : [...CENTRE, ...cars.filter((c) => Math.abs(c.x) < 320 && Math.abs(c.z) < 220)];
  const xs = points.map((p) => p.x), zs = points.map((p) => p.z);
  const x = Math.min(...xs), z = Math.min(...zs);
  return { x, z, w: Math.max(...xs) - x, d: Math.max(...zs) - z };
}

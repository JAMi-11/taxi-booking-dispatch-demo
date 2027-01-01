import assert from "node:assert/strict";
import { along, dist, length, NODES, PLACES, route, START } from "./city.ts";
import { DEFAULTS, fare, fits, miles, nextAssignment, progress, type Job } from "./rules.ts";

for (const p of PLACES) for (let n = 0; n < NODES.length; n += 7) assert.equal(route(n, p.node).at(-1), p.node, `no road to ${p.id}`);
for (const a of PLACES) for (const b of PLACES) if (a !== b) {
  const road = length(route(a.node, b.node)), crow = dist(NODES[a.node], NODES[b.node]);
  assert.ok(road >= crow - 0.5 && road < crow * 2.5 + 80, `odd road distance ${a.id} to ${b.id}: ${Math.round(road)} against ${Math.round(crow)}`);
}
assert.ok(miles("station", "airport") > 8 && miles("station", "airport") < 16, "airport run in miles");
const noon = Date.parse("2026-12-26T12:00:00Z"), late = Date.parse("2026-12-26T23:00:00Z");
assert.ok(miles("station", "airport") > 1);
assert.equal(fare(DEFAULTS, "station", "airport", "saloon", noon), Math.round((Math.max(7, 3.5 + 2.4 * miles("station", "airport")) + 3) * 100) / 100);
assert.ok(fare(DEFAULTS, "station", "park", "saloon", late) > fare(DEFAULTS, "station", "park", "saloon", noon), "night surcharge");
assert.ok(fits("mpv", { cls: "saloon", pax: 2 }) && !fits("saloon", { cls: "mpv", pax: 2 }) && !fits("saloon", { cls: "saloon", pax: 5 }));
const job = { pickup: "station", dropoff: "park", status: "assigned", assigned: noon, from_node: START[1], due: noon } as Job;
const phases = new Set<string>();
for (let s = 0; s < 120; s++) phases.add(progress(job, noon + s * 1000).phase);
assert.deepEqual([...phases], ["enroute", "arrived", "onboard", "completed"]);
assert.equal(along(route(0, PLACES[3].node), 1).node, PLACES[3].node);
const big = { id: 1, cls: "mpv", pax: 6, pickup: "station", status: "booked" } as Job, small = { id: 2, cls: "saloon", pax: 1, pickup: "park", status: "booked" } as Job;
const saloonOnly = [{ id: "d1", node: 0, duty: 1 }];
assert.equal(nextAssignment([big, small], [big, small], saloonOnly)?.job.id, 2, "a job nobody suits must not block the queue");
assert.equal(nextAssignment([big], [big], saloonOnly), null);
console.log("rules ok");

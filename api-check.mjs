// End-to-end checks against a running preview: npm run preview, then node api-check.mjs
import assert from "node:assert/strict";

const BASE = process.argv[2] ?? "http://localhost:3003";

function visitor() {
  let cookie = "";
  return async (method, path, body, type = "application/json") => {
    const res = await fetch(`${BASE}/api/${path}`, { method, headers: { cookie, ...(method !== "GET" && { "content-type": type }) }, body: body && JSON.stringify(body) });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: res.status, data: await res.json() };
  };
}

const a = visitor(), b = visitor();
assert.equal((await visitor()("GET", "admin/board")).status, 401, "only GET fares may start a session");
await a("GET", "fares");
await b("GET", "fares");
const fares = (await a("GET", "fares")).data;
await a("PUT", "admin/settings", { ...fares, auto: false });

const trip = { pickup: "station", dropoff: "park", cls: "saloon", pax: 2, name: "Test Rider", phone: "07700 900999", note: "" };
const made = await a("POST", "book", trip);
assert.equal(made.status, 200);
const { ref } = made.data;
assert.equal((await a("GET", `track?ref=${ref}`)).data.job.status, "booked");
assert.equal((await b("GET", `track?ref=${ref}`)).status, 404, "another visitor must not see it");

const board = async () => (await a("GET", "admin/board")).data;
let state = await board();
const job = () => state.jobs.find((j) => j.ref === ref);
const second = (await a("POST", "admin/jobs", { ...trip, pickup: "tower" })).data.ref;
state = await board();
const other = state.jobs.find((j) => j.ref === second);

// Eight simultaneous requests for one driver across two jobs: exactly one wins.
const race = await Promise.all(Array.from({ length: 8 }, (_, i) => a("PATCH", "admin/jobs", { id: i % 2 ? job().id : other.id, action: "assign", driver: "d4" })));
assert.equal(race.filter((r) => r.status === 200).length, 1, "one driver, one job");
state = await board();
assert.equal(state.jobs.filter((j) => j.driver === "d4" && j.status === "assigned").length, 1);
const holder = state.jobs.find((j) => j.driver === "d4" && j.status === "assigned");

assert.equal((await a("PATCH", "admin/drivers", { id: "d4", duty: false })).status, 409, "busy driver stays on duty");
assert.equal((await a("PATCH", "admin/jobs", { id: holder.id, action: "assign", driver: "d5" })).status, 200, "reassign");
assert.equal((await a("PATCH", "admin/jobs", { id: holder.id, action: "unassign" })).status, 200);
assert.equal((await a("PATCH", "admin/drivers", { id: "d4", duty: false })).status, 200);
assert.equal((await a("PATCH", "admin/jobs", { id: holder.id, action: "assign", driver: "d4" })).status, 409, "off duty");
assert.equal((await b("PATCH", "admin/jobs", { id: holder.id, action: "cancel" })).status, 404);
assert.equal((await a("POST", "cancel", { ref })).status, 200);
assert.equal((await a("POST", "cancel", { ref })).status, 400);

const later = (await a("POST", "book", { ...trip, due: Date.now() + 2 * 3600_000 })).data.ref;
state = await board();
assert.equal((await a("PATCH", "admin/jobs", { id: state.jobs.find((j) => j.ref === later).id, action: "assign", driver: "d5" })).status, 400, "too early");

for (const bad of [{ pickup: "moon" }, { dropoff: "station" }, { cls: "bus" }, { pax: 9 }, { pax: 0 }, { name: "x" }, { phone: "abc" }, { note: "x".repeat(201) }, { due: 5 }, { due: "soon" }])
  assert.equal((await a("POST", "book", { ...trip, ...bad })).status, 400, JSON.stringify(bad));
assert.equal((await a("POST", "book", trip, "text/plain")).status, 415);
assert.equal((await a("POST", "book", null)).status, 400);
assert.equal((await a("PUT", "admin/settings", { ...fares, perMile: -1 })).status, 400);
await a("PUT", "admin/settings", { ...fares, perMile: 9 });
assert.equal((await a("GET", "quote")).data.perMile, 9, "home page fares follow the visitor's fares");
const stranger = await visitor()("GET", "quote");
assert.equal(stranger.data.perMile, 2.4);
await a("POST", "admin/reset", {});
assert.equal((await a("GET", "fares")).data.auto, true);
for (let i = 0; i < 4; i++) assert.equal((await a("POST", "admin/reset", {})).status, 200);
await a("PUT", "admin/settings", { ...fares, resets: 0 });
assert.equal((await a("POST", "admin/reset", {})).status, 429, "resets are limited, and saving fares does not restore them");
console.log("api ok");

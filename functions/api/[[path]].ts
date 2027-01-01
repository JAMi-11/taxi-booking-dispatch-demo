// The whole API. Every query is scoped to the visitor's own demo session.
import { along, place, PLACES } from "../../src/lib/city.ts";
import { ASSIGN_WINDOW_MS, AUTO_DELAY_MS, carClass, cleanPhone, DEFAULTS, driveMs, DRIVERS, fare, fits, guestError, miles, nextAssignment, progress, type Car, type ClassId, type Job, type Settings } from "../../src/lib/rules.ts";

type Stmt = { bind(...v: unknown[]): Stmt; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes: number } }> };
type DB = { prepare(sql: string): Stmt; batch(s: Stmt[]): Promise<unknown> };
type Body = Record<string, unknown>;

class Fail extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

const MAX_JOBS = 150, MAX_DEMO_JOBS = 60;
// Starting or resetting a session writes about 40 rows. These keep one script from using up the
// free database's daily writes: at most 300 x (1 + 5) x 40 = 72,000 of 100,000.
const MAX_SESSIONS_PER_DAY = 300, MAX_RESETS = 5;
const RESETS = "coalesce(json_extract(sessions.settings, '$.resets'), 0)";
const COLS = "id, ref, created, due, pickup, dropoff, cls, pax, name, phone, note, fare, miles, status, driver, assigned, from_node, source";

const newRef = () => "NJ-" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");

const sessionId = (request: Request) => /(?:^|; )nightjar2=([0-9a-f-]{36})/.exec(request.headers.get("cookie") ?? "")?.[1];

async function open(db: DB, request: Request, mayStart: boolean) {
  const sid = sessionId(request);
  if (sid) {
    const row = await db.prepare("SELECT settings FROM sessions WHERE id = ?").bind(sid).first<{ settings: string }>();
    if (row) return { sid, settings: JSON.parse(row.settings) as Settings, cookie: null };
  }
  // A new session writes several rows, so only the call the pages make first may start one.
  if (!mayStart) throw new Fail("Your demo session has ended. Reload the page.", 401);
  const id = crypto.randomUUID(), now = Date.now();
  // Counted and claimed in one statement, so a burst of requests cannot slip past the limit.
  const claim = await db.prepare("INSERT INTO sessions (id, created, settings) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM sessions WHERE created > ?4) < ?5")
    .bind(id, now, JSON.stringify(DEFAULTS), now - 864e5, MAX_SESSIONS_PER_DAY).run();
  if (!claim.meta.changes) throw new Fail("This demo has had all its visitors for today. Please try again tomorrow.", 429);
  await reset(db, id);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return { sid: id, settings: DEFAULTS, cookie: `nightjar2=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}` };
}

const FIELDS = ["ref", "created", "due", "pickup", "dropoff", "cls", "pax", "name", "phone", "note", "fare", "miles", "status", "driver", "assigned", "from_node", "source"] as const;
const insertRows = (db: DB, sid: string, rows: Omit<Job, "id">[]) =>
  db.prepare(`INSERT INTO jobs (session, ${FIELDS.join(", ")}) SELECT ?1, ${FIELDS.map((k) => `json_extract(value, '$.${k}')`).join(", ")} FROM json_each(?2)`).bind(sid, JSON.stringify(rows));

const NAMES = ["Amelia Hart", "Rahim Uddin", "Priya Shah", "Tom Ellery", "Grace Lin", "Oliver Penn", "Farhana Begum", "Lucas Meyer", "Hannah Cole", "Maya Fernandes"];
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** An invented booking, used for seed data and to keep the dispatch screen alive. */
function demoJob(settings: Settings, now: number, over: Partial<Job> = {}): Omit<Job, "id"> {
  const pickup = over.pickup ?? pick(PLACES).id;
  const dropoff = over.dropoff ?? pick(PLACES.filter((p) => p.id !== pickup)).id;
  const cls = over.cls ?? pick<ClassId>(["saloon", "saloon", "estate", "mpv"]);
  const due = over.due ?? now;
  return {
    ref: newRef(), created: now, due, pickup, dropoff, cls, pax: 1 + Math.floor(Math.random() * 3), name: pick(NAMES), phone: "07700900" + (100 + Math.floor(Math.random() * 900)), note: "",
    fare: fare(settings, pickup, dropoff, cls, due), miles: miles(pickup, dropoff), status: "booked", driver: null, assigned: null, from_node: null, source: "demo", ...over,
  };
}

async function reset(db: DB, sid: string) {
  const now = Date.now(), old = now - 90_000_000;
  const stale = "session = ?1 OR session IN (SELECT id FROM sessions WHERE created < ?2)";
  const ride = (d: number, pickup: string, dropoff: string, agoSeconds: number) => {
    const car = DRIVERS[d];
    return demoJob(DEFAULTS, now - 60_000, { pickup, dropoff, cls: car.cls, status: "assigned", driver: car.id, assigned: now - agoSeconds * 1000, from_node: car.node });
  };
  const past = (d: number, pickup: string, dropoff: string, hours: number) =>
    demoJob(DEFAULTS, now - hours * 3_600_000, { pickup, dropoff, cls: DRIVERS[d].cls, status: "completed", driver: DRIVERS[d].id, assigned: now - hours * 3_600_000, from_node: DRIVERS[d].node });
  await db.batch([
    db.prepare(`DELETE FROM jobs WHERE ${stale}`).bind(sid, old),
    db.prepare(`DELETE FROM drivers WHERE ${stale}`).bind(sid, old),
    db.prepare("DELETE FROM sessions WHERE created < ?2 AND id <> ?1").bind(sid, old),
    // Fresh settings, but the count of resets stays.
    db.prepare(`INSERT INTO sessions (id, created, settings) VALUES (?1, ?2, ?3)
      ON CONFLICT (id) DO UPDATE SET created = ?2, settings = json_set(?3, '$.resets', ${RESETS})`).bind(sid, now, JSON.stringify(DEFAULTS)),
    db.prepare("INSERT INTO drivers (session, id, node, duty) SELECT ?1, json_extract(value, '$.id'), json_extract(value, '$.node'), json_extract(value, '$.duty') FROM json_each(?2)")
      .bind(sid, JSON.stringify(DRIVERS.map((d) => ({ id: d.id, node: d.node, duty: d.id === "d8" ? 0 : 1 })))),
    insertRows(db, sid, [
      past(0, "station", "airport", 5), past(1, "lowry", "tower", 4), past(2, "airport", "townhall", 3), past(3, "hospital", "park", 2), past(5, "stadium", "station", 1),
      ride(0, "townhall", "airport", 4), ride(1, "university", "lowry", 6), ride(2, "victoria", "stadium", 1),
      demoJob(DEFAULTS, now, { pickup: "tower", dropoff: "oxford", cls: "saloon" }),
      demoJob(DEFAULTS, now, { pickup: "market", dropoff: "etihad", cls: "estate", due: now + 3 * 3_600_000 }),
    ]),
  ]);
}

const allJobs = async (db: DB, sid: string) => (await db.prepare(`SELECT ${COLS} FROM jobs WHERE session = ? ORDER BY due, id`).bind(sid).all<Job>()).results;
const allCars = async (db: DB, sid: string) => (await db.prepare("SELECT id, node, duty FROM drivers WHERE session = ?").bind(sid).all<Car>()).results;

/** The one write that gives a job to a driver. It fails if either side changed in the meantime. */
async function assign(db: DB, sid: string, job: Job, carId: string) {
  const car = (await allCars(db, sid)).find((c) => c.id === carId);
  const info = DRIVERS.find((d) => d.id === carId);
  if (!car || !info) throw new Fail("Unknown driver.", 404);
  if (!car.duty) throw new Fail("That driver is off duty.", 409);
  if (!fits(info.cls, job)) throw new Fail("That car does not suit this booking.");
  const done = await db.prepare(`UPDATE jobs SET status = 'assigned', driver = ?3, assigned = ?4, from_node = ?5
    WHERE session = ?1 AND id = ?2 AND status = ?6 AND driver IS ?7
    AND NOT EXISTS (SELECT 1 FROM jobs x WHERE x.session = ?1 AND x.driver = ?3 AND x.status = 'assigned')
    AND EXISTS (SELECT 1 FROM drivers d WHERE d.session = ?1 AND d.id = ?3 AND d.duty = 1)`)
    .bind(sid, job.id, carId, Date.now(), car.node, job.status, job.driver).run();
  if (!done.meta.changes) throw new Fail("That driver or job has just been taken. Check the board and try again.", 409);
}

/** Brings stored state up to date: finished trips, automatic dispatch and demo traffic. */
async function settle(db: DB, sid: string, settings: Settings) {
  const now = Date.now();
  let jobs = await allJobs(db, sid);
  for (const j of jobs) {
    if (j.status !== "assigned" || progress(j, now).phase !== "completed") continue;
    const done = await db.prepare("UPDATE jobs SET status = 'completed' WHERE session = ? AND id = ? AND status = 'assigned' AND driver = ?").bind(sid, j.id, j.driver).run();
    if (done.meta.changes) await db.prepare("UPDATE drivers SET node = ? WHERE session = ? AND id = ?").bind(place(j.dropoff)!.node, sid, j.driver).run();
    j.status = "completed";
  }
  if (!settings.auto) return jobs;
  const soon = jobs.filter((j) => j.status === "assigned" || (j.status === "booked" && j.due - now < 5 * 60_000));
  const waiting = soon.filter((j) => j.status === "booked" && now - j.created >= AUTO_DELAY_MS);
  let changed = false;
  const next = waiting.length ? nextAssignment(waiting, jobs, await allCars(db, sid)) : null;
  // Another request may have assigned it first; that is fine.
  if (next) { await assign(db, sid, next.job, next.driver).catch((e) => { if (!(e instanceof Fail)) throw e; }); changed = true; }
  if (soon.length < 3 && jobs.filter((j) => j.source === "demo").length < MAX_DEMO_JOBS && jobs.length < MAX_JOBS && now - Math.max(0, ...jobs.map((j) => j.created)) > 8000) {
    await insertRows(db, sid, [demoJob(settings, now)]).run();
    changed = true;
  }
  if (changed) jobs = await allJobs(db, sid);
  return jobs;
}

async function create(db: DB, sid: string, settings: Settings, body: Body, source: Job["source"]) {
  const problem = guestError(body.name, body.phone, body.note ?? "");
  if (problem) throw new Fail(problem);
  const { pickup, dropoff, cls, pax, due } = body as { pickup: string; dropoff: string; cls: ClassId; pax: number; due: unknown };
  if (!place(pickup) || !place(dropoff)) throw new Fail("Choose a pickup and a drop-off.");
  if (pickup === dropoff) throw new Fail("Pickup and drop-off must be different.");
  const car = carClass(cls);
  if (!car) throw new Fail("Choose a car type.");
  if (!Number.isInteger(pax) || pax < 1 || pax > car.seats) throw new Fail(`A ${car.name} takes 1 to ${car.seats} passengers.`);
  const now = Date.now();
  if (due != null && (!Number.isInteger(due) || (due as number) < now + 10 * 60_000 || (due as number) > now + 7 * 864e5))
    throw new Fail("Pre-bookings must be between 10 minutes and 7 days from now.");
  const count = await db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE session = ?").bind(sid).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_JOBS) throw new Fail("This demo is full. Use Reset demo data in dispatch.", 429);
  const row = demoJob(settings, now, { pickup, dropoff, cls, pax, due: (due as number) ?? now, name: (body.name as string).trim(), phone: cleanPhone(body.phone as string), note: ((body.note as string) ?? "").trim(), source });
  await insertRows(db, sid, [row]).run();
  return { ref: row.ref, fare: row.fare };
}

/** Takes a job away from its driver, leaving the car where it had got to. */
async function release(db: DB, sid: string, job: Job) {
  if (job.status !== "assigned") return;
  const p = progress(job, Date.now());
  if (p.phase === "onboard" || p.phase === "completed") throw new Fail("The passenger is already on board.", 409);
  await db.prepare("UPDATE drivers SET node = ? WHERE session = ? AND id = ?").bind(along(p.path, p.t).node, sid, job.driver).run();
}

async function cancel(db: DB, sid: string, job: Job) {
  if (job.status !== "booked" && job.status !== "assigned") throw new Fail("This booking can no longer be cancelled.");
  await release(db, sid, job);
  const done = await db.prepare("UPDATE jobs SET status = 'cancelled' WHERE session = ? AND id = ? AND status = ?").bind(sid, job.id, job.status).run();
  if (!done.meta.changes) throw new Fail("This booking has just changed. Try again.", 409);
  return { ok: true };
}

async function act(db: DB, sid: string, job: Job, body: Body) {
  switch (body.action) {
    case "assign": {
      if (job.status !== "booked" && job.status !== "assigned") throw new Fail("This job is closed.");
      if (job.due - Date.now() > ASSIGN_WINDOW_MS) throw new Fail("Pre-booked jobs can be assigned from 30 minutes before pickup.");
      if (job.driver === body.driver) throw new Fail("That driver already has this job.");
      await release(db, sid, job);
      await assign(db, sid, job, String(body.driver));
      return { ok: true };
    }
    case "unassign": {
      if (job.status !== "assigned") throw new Fail("This job has no driver.");
      await release(db, sid, job);
      // Restart the automatic-dispatch delay, so it does not grab the job straight back.
      const done = await db.prepare("UPDATE jobs SET status = 'booked', driver = NULL, assigned = NULL, from_node = NULL, created = ? WHERE session = ? AND id = ? AND status = 'assigned' AND driver = ?").bind(Date.now(), sid, job.id, job.driver).run();
      if (!done.meta.changes) throw new Fail("This job has just changed. Check the board and try again.", 409);
      return { ok: true };
    }
    case "cancel": return cancel(db, sid, job);
  }
  throw new Fail("Unknown action.");
}

async function jobBy(db: DB, sid: string, column: "id" | "ref", value: unknown) {
  const job = await db.prepare(`SELECT ${COLS} FROM jobs WHERE session = ? AND ${column} = ?`).bind(sid, value).first<Job>();
  if (!job) throw new Fail("Booking not found.", 404);
  return job;
}

async function handle(db: DB, request: Request, path: string, sid: string, settings: Settings) {
  const url = new URL(request.url);
  const method = request.method;
  let body: Body = {};
  if (method !== "GET") {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Fail("Send JSON.", 415);
    const parsed: unknown = await request.json().catch(() => null);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Fail("Send a JSON object.");
    body = parsed as Body;
  }
  const ref = () => String((method === "GET" ? url.searchParams.get("ref") : body.ref) ?? "").trim().toUpperCase();
  switch (`${method} ${path}`) {
    case "GET fares": return settings;
    case "POST book": return create(db, sid, settings, body, "online");
    case "GET track": {
      const jobs = await settle(db, sid, settings);
      const job = jobs.find((j) => j.ref === ref());
      if (!job) throw new Fail("No booking with that reference in this browser.", 404);
      const car = (await allCars(db, sid)).find((c) => c.id === job.driver);
      return { now: Date.now(), job, node: car?.node ?? null };
    }
    case "POST cancel": return cancel(db, sid, await jobBy(db, sid, "ref", ref()));
    case "GET admin/board": {
      const jobs = await settle(db, sid, settings);
      return { now: Date.now(), jobs, cars: await allCars(db, sid), settings };
    }
    case "POST admin/jobs": return create(db, sid, settings, body, "phone");
    case "PATCH admin/jobs": await settle(db, sid, { ...settings, auto: false }); return act(db, sid, await jobBy(db, sid, "id", Number(body.id)), body);
    case "PATCH admin/drivers": {
      await settle(db, sid, { ...settings, auto: false });
      if (typeof body.duty !== "boolean") throw new Fail("Choose on or off duty.");
      const done = await db.prepare(`UPDATE drivers SET duty = ?3 WHERE session = ?1 AND id = ?2 AND (?3 = 1 OR NOT EXISTS (SELECT 1 FROM jobs x WHERE x.session = ?1 AND x.driver = ?2 AND x.status = 'assigned'))`)
        .bind(sid, String(body.id), body.duty ? 1 : 0).run();
      if (!done.meta.changes) throw new Fail("A driver with a job cannot go off duty.", 409);
      return { ok: true };
    }
    case "PUT admin/settings": {
      const num = (k: string, max: number) => { const v = body[k]; if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) throw new Fail(`Check the value for ${k} (0 to ${max}).`); return Math.round(v * 100) / 100; };
      if (typeof body.auto !== "boolean") throw new Fail("Choose automatic dispatch on or off.");
      const next: Settings = { base: num("base", 50), perMile: num("perMile", 20), minFare: num("minFare", 100), night: num("night", 100), airport: num("airport", 50), auto: body.auto };
      await db.prepare(`UPDATE sessions SET settings = json_set(?1, '$.resets', ${RESETS}) WHERE id = ?2`).bind(JSON.stringify(next), sid).run();
      return { ok: true };
    }
    case "POST admin/reset": {
      const turn = await db.prepare(`UPDATE sessions SET settings = json_set(settings, '$.resets', ${RESETS} + 1) WHERE id = ?1 AND ${RESETS} < ?2`).bind(sid, MAX_RESETS).run();
      if (!turn.meta.changes) throw new Fail("This demo can be reset 5 times. Come back tomorrow for a fresh one.", 429);
      await reset(db, sid);
      return { ok: true };
    }
  }
  throw new Fail("Not found.", 404);
}

export async function onRequest({ request, env, params }: { request: Request; env: { DB: DB }; params: { path?: string | string[] } }) {
  const headers = new Headers({ "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  try {
    const path = [params.path ?? []].flat().join("/");
    if (request.method === "GET" && path === "quote") {
      const sid = sessionId(request);
      const row = sid ? await env.DB.prepare("SELECT settings FROM sessions WHERE id = ?").bind(sid).first<{ settings: string }>() : null;
      return new Response(row?.settings ?? JSON.stringify(DEFAULTS), { headers });
    }
    const { sid, settings, cookie } = await open(env.DB, request, request.method === "GET" && path === "fares");
    if (cookie) headers.set("set-cookie", cookie);
    const data = await handle(env.DB, request, path, sid, settings);
    return new Response(JSON.stringify(data), { headers });
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Fail ? e.message : "Something went wrong. Please try again." }), { status: e instanceof Fail ? e.status : 500, headers });
  }
}

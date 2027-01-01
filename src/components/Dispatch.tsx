"use client";
import { useState } from "react";
import { place } from "../lib/city";
import { api } from "../lib/api";
import { ASSIGN_WINDOW_MS, candidates, DRIVERS, money, PHASE_LABEL, progress, tripRoute, type Car, type Job, type Settings } from "../lib/rules";
import { clock, countdown, mapCar, useLive, useNow } from "./live";
import MapView from "./MapView";
import TripForm from "./TripForm";

type Board = { now: number; jobs: Job[]; cars: Car[]; settings: Settings };
const TABS = ["Live", "New phone booking", "History", "Fares & settings"] as const;

function Fares({ settings, save }: { settings: Settings; save: (s: Settings) => Promise<boolean> }) {
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(false);
  const field = (k: "base" | "perMile" | "minFare" | "night" | "airport", label: string) => (
    <label className="field">{label}<input type="number" step="0.1" min="0" value={Number.isNaN(form[k]) ? "" : form[k]} onChange={(e) => { setForm({ ...form, [k]: e.target.valueAsNumber }); setSaved(false); }} /></label>
  );
  return (
    <form className="panel solo" onSubmit={async (e) => { e.preventDefault(); setSaved(await save(form)); }}>
      {field("base", "Base fare (£)")}{field("perMile", "Per mile (£)")}{field("minFare", "Minimum fare (£)")}{field("night", "Night surcharge (%), 22:00 to 06:00")}{field("airport", "Airport fee (£)")}
      <label className="check"><input type="checkbox" checked={form.auto} onChange={(e) => { setForm({ ...form, auto: e.target.checked }); setSaved(false); }} /> Assign waiting jobs automatically after 45 seconds, and keep demo calls coming</label>
      <button className="btn">Save</button>
      {saved && <p role="status">Saved. New bookings use these fares.</p>}
    </form>
  );
}

export default function Dispatch() {
  const { data, offset, error, reload } = useLive<Board>("admin/board");
  const now = useNow(offset);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Live");
  const [picked, setPicked] = useState<number | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [trip, setTrip] = useState({ pickup: "", dropoff: "" });
  const [problem, setProblem] = useState("");
  if (!data) return error ? <p className="error" role="alert">{error}</p> : <p className="lead">Opening the desk…</p>;
  const { jobs, cars, settings } = data;

  const run = async (method: string, path: string, body: unknown) => {
    setProblem("");
    try { await api(method, path, body); reload(); return true; } catch (e) { setProblem((e as Error).message); reload(); return false; }
  };
  const phase = (j: Job) => progress(j, now).phase;
  const open = jobs.filter((j) => j.status === "booked" || (j.status === "assigned" && phase(j) !== "completed"));
  const closed = jobs.filter((j) => !open.includes(j)).sort((a, b) => b.created - a.created);
  const active = new Map(open.filter((j) => j.driver).map((j) => [j.driver!, j]));
  const job = open.find((j) => j.id === picked) ?? (driverId ? active.get(driverId) : undefined);
  const mapCars = cars.map((c) => mapCar(c.id, c.node, active.get(c.id), !!c.duty, offset));
  const focus = job?.driver ?? driverId;
  const waiting = open.filter((j) => !j.driver);
  const revenue = jobs.filter((j) => j.status !== "cancelled" && phase(j) === "completed").reduce((s, j) => s + j.fare, 0);
  // On narrow screens the details sit below the job list, so bring them into view.
  const reveal = () => { if (matchMedia("(max-width: 1100px)").matches) setTimeout(() => document.querySelector(".detail")?.scrollIntoView({ block: "nearest" }), 50); };
  const pick = (j: Job) => { setPicked(j.id); setDriverId(null); reveal(); };

  const options = job ? candidates(job, open, cars) : [];
  const early = !!job && job.due - now > ASSIGN_WINDOW_MS;

  return (
    <div className="desk">
      <div className="desk-head">
        <h1>Dispatch desk</h1>
        <label className="check"><input type="checkbox" checked={settings.auto} onChange={(e) => run("PUT", "admin/settings", { ...settings, auto: e.target.checked })} /> Auto-dispatch</label>
        <button type="button" className="btn ghost small" onClick={() => { setPicked(null); setDriverId(null); run("POST", "admin/reset", {}); }}>Reset demo data</button>
      </div>
      <dl className="stats">
        <div className={waiting.length ? "hot" : ""}><dt>Waiting</dt><dd>{waiting.length}</dd></div>
        <div><dt>Live trips</dt><dd>{open.length - waiting.length}</dd></div>
        <div><dt>Free cars</dt><dd>{cars.filter((c) => c.duty && !active.has(c.id)).length}</dd></div>
        <div><dt>Completed</dt><dd>{closed.filter((j) => phase(j) === "completed").length}</dd></div>
        <div><dt>Takings</dt><dd>{money(revenue)}</dd></div>
      </dl>
      <div className="seg tabs" role="group" aria-label="Desk section">{TABS.map((t) => <button type="button" key={t} aria-pressed={tab === t} onClick={() => { setTab(t); setProblem(""); }}>{t}</button>)}</div>
      {(problem || error) && <p className="error" role="alert">{problem || error}</p>}

      {tab === "Live" && (
        <div className="board">
          <section className="queue" aria-label="Jobs">
            <h2>Jobs</h2>
            {!open.length && <p className="muted">No open jobs.</p>}
            <ul>
              {open.map((j) => (
                <li key={j.id}>
                  <button type="button" className={`job ${phase(j)}`} aria-pressed={job?.id === j.id} onClick={() => pick(j)}>
                    <span><b>{j.ref}</b><em>{!j.driver && j.due - now > ASSIGN_WINDOW_MS ? clock(j.due) : PHASE_LABEL[phase(j)]}</em></span>
                    <span>{place(j.pickup)!.name} → {place(j.dropoff)!.name}</span>
                    <small>{j.name} · {j.pax} pax · {j.cls} · {money(j.fare)}{j.source === "online" ? " · web" : j.source === "phone" ? " · phone" : ""}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <div className="mapbox desk-map">
            <MapView cars={mapCars} selected={focus} pickup={job?.pickup} dropoff={job?.dropoff}
              path={job ? (job.driver ? progress(job, now).path : tripRoute(job.pickup, job.dropoff)) : undefined}
              onCar={(id) => { setDriverId(id); setPicked(active.get(id)?.id ?? null); reveal(); }} />
          </div>
          <section className="side" aria-label="Details">
            {job && (
              <div className="detail">
                <h2>{job.ref}</h2>
                <p>{job.name} · {job.phone}<br />{place(job.pickup)!.name} → {place(job.dropoff)!.name}<br />{job.pax} passenger{job.pax > 1 ? "s" : ""} · {job.cls} · {money(job.fare)} · pickup {clock(job.due)}</p>
                {job.note && <p className="muted">“{job.note}”</p>}
                {job.driver && <p><b>{DRIVERS.find((d) => d.id === job.driver)!.name}</b> · {PHASE_LABEL[phase(job)]} · {countdown(progress(job, now).left)} left</p>}
                {early ? <p className="muted">Can be assigned from 30 minutes before pickup.</p> : phase(job) !== "onboard" && (
                  <>
                    <h3>{job.driver ? "Reassign to" : "Assign to"}</h3>
                    {!options.length && <p className="muted">No suitable car is free.</p>}
                    <ul>{options.slice(0, 4).map((o, i) => (
                      <li key={o.id}><button type="button" className="option" onClick={() => run("PATCH", "admin/jobs", { id: job.id, action: "assign", driver: o.id })}>
                        <span>{o.name}<small>{o.cls} · {countdown(o.ms)} away</small></span><b>{i === 0 ? "Nearest" : "Assign"}</b>
                      </button></li>
                    ))}</ul>
                  </>
                )}
                {phase(job) !== "onboard" && (
                  <p className="actions">
                    {job.driver && <button type="button" className="btn ghost small" onClick={() => run("PATCH", "admin/jobs", { id: job.id, action: "unassign" })}>Unassign</button>}
                    <button type="button" className="btn ghost small" onClick={() => run("PATCH", "admin/jobs", { id: job.id, action: "cancel" })}>Cancel job</button>
                  </p>
                )}
              </div>
            )}
            <h2>Drivers</h2>
            <ul className="drivers">
              {cars.map((c) => {
                const d = DRIVERS.find((x) => x.id === c.id)!, j = active.get(c.id);
                return (
                  <li key={c.id}>
                    <button type="button" aria-pressed={focus === c.id} onClick={() => { setDriverId(c.id); setPicked(j?.id ?? null); }}>
                      <i className={j ? "busy" : c.duty ? "free" : "off"} aria-hidden="true" />
                      <span>{d.name}<small>{d.plate} · {d.cls} · {j ? PHASE_LABEL[phase(j)] : c.duty ? "Free" : "Off duty"}</small></span>
                    </button>
                    <label className="switch"><input type="checkbox" checked={!!c.duty} disabled={!!j} onChange={(e) => run("PATCH", "admin/drivers", { id: c.id, duty: e.target.checked })} /><span className="sr">{d.name} on duty</span></label>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {tab === "New phone booking" && (
        <div className="split booking">
          <div className="panel"><TripForm settings={settings} path="admin/jobs" submit="Add to the queue" trip={trip} setTrip={setTrip} onDone={() => { setTrip({ pickup: "", dropoff: "" }); setTab("Live"); reload(); }} /></div>
          <div className="mapbox tall"><MapView pickup={trip.pickup} dropoff={trip.dropoff} path={trip.pickup && trip.dropoff && trip.pickup !== trip.dropoff ? tripRoute(trip.pickup, trip.dropoff) : undefined}
            onPlace={(id) => setTrip((t) => (!t.pickup || t.dropoff ? { pickup: id, dropoff: "" } : id === t.pickup ? t : { ...t, dropoff: id }))} /></div>
        </div>
      )}

      {tab === "History" && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Ref</th><th>Time</th><th>Passenger</th><th>Trip</th><th>Driver</th><th>Fare</th><th>Status</th></tr></thead>
            <tbody>{closed.map((j) => <tr key={j.id}><td>{j.ref}</td><td>{clock(j.due)}</td><td>{j.name}</td><td>{place(j.pickup)!.name} → {place(j.dropoff)!.name}</td><td>{DRIVERS.find((d) => d.id === j.driver)?.name ?? "—"}</td><td>{money(j.fare)}</td><td><span className={`badge ${phase(j)}`}>{PHASE_LABEL[phase(j)]}</span></td></tr>)}</tbody>
          </table>
        </div>
      )}

      {tab === "Fares & settings" && <Fares settings={settings} save={(s) => run("PUT", "admin/settings", s)} />}
    </div>
  );
}

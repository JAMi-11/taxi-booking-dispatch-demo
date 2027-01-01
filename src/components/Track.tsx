"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { place } from "../lib/city";
import { api } from "../lib/api";
import { DRIVERS, money, PHASE_LABEL, progress, tripRoute, type Job } from "../lib/rules";
import { clock, countdown, mapCar, useLive, useNow } from "./live";
import MapView from "./MapView";

const STEPS = ["booked", "enroute", "arrived", "onboard", "completed"] as const;

function Ride({ reference }: { reference: string }) {
  const { data, offset, error, reload } = useLive<{ now: number; job: Job; node: number | null }>(`track?ref=${encodeURIComponent(reference)}`);
  const now = useNow(offset);
  const [problem, setProblem] = useState("");
  if (!data) return <div className="panel solo">{error ? <p className="error" role="alert">{error}</p> : <p>Finding your booking…</p>}<p><Link href="/book">Book a new ride</Link></p></div>;
  const { job, node } = data;
  const p = progress(job, now);
  const car = DRIVERS.find((d) => d.id === job.driver);
  const open = p.phase !== "completed" && p.phase !== "cancelled";
  const scheduled = job.status === "booked" && job.due > now;
  const cancel = async () => {
    setProblem("");
    try { await api("POST", "cancel", { ref: job.ref }); reload(); } catch (e) { setProblem((e as Error).message); }
  };
  const cars = car && open && node !== null ? [mapCar(car.id, node, job, true, offset)] : [];
  return (
    <div className="split booking">
      <div className="panel">
        <p className="eyebrow">Booking {job.ref}</p>
        <h1 aria-live="polite">{scheduled ? "Pre-booked" : PHASE_LABEL[p.phase]}</h1>
        {open && p.phase !== "booked" && <p className="eta">{p.phase === "onboard" ? "Arriving in" : p.phase === "arrived" ? "Leaving in" : "With you in"} <b>{countdown(p.left)}</b></p>}
        {scheduled && <p>Pickup {clock(job.due)}. A driver is assigned from 30 minutes before.</p>}
        {p.phase !== "cancelled" && <ol className="timeline">{STEPS.map((s, i) => <li key={s} className={i <= STEPS.indexOf(p.phase as (typeof STEPS)[number]) ? "done" : ""}>{PHASE_LABEL[s]}</li>)}</ol>}
        {car && <div className="driver"><span className="avatar" aria-hidden="true">{car.name.split(" ").map((w) => w[0]).join("")}</span><p><b>{car.name}</b><br />{car.plate} · {car.cls}</p></div>}
        <dl className="trip-facts">
          <div><dt>From</dt><dd>{place(job.pickup)!.name}</dd></div>
          <div><dt>To</dt><dd>{place(job.dropoff)!.name}</dd></div>
          <div><dt>Fare</dt><dd>{money(job.fare)} · {job.miles} miles</dd></div>
        </dl>
        {(problem || error) && <p className="error" role="alert">{problem || error}</p>}
        {open && p.phase !== "onboard" && <button type="button" className="btn ghost" onClick={cancel}>Cancel booking</button>}
        {!open && <Link className="btn" href="/book">Book another ride</Link>}
        <p className="muted">Demo clock: cars move about 20 times faster than real life. <a href="/dispatch" target="_blank">See this booking on the dispatch desk ↗</a></p>
      </div>
      <div className="mapbox tall"><MapView cars={cars} follow={cars[0]?.id} selected={cars[0]?.id} pickup={job.pickup} dropoff={job.dropoff} path={open ? (p.phase === "booked" ? tripRoute(job.pickup, job.dropoff) : p.path) : undefined} /></div>
    </div>
  );
}

function Find() {
  const router = useRouter();
  const [ref, setRef] = useState("");
  return (
    <form className="panel solo" onSubmit={(e) => { e.preventDefault(); if (ref.trim()) router.push(`/track?ref=${encodeURIComponent(ref.trim().toUpperCase())}`); }}>
      <h1>My ride</h1>
      <label className="field">Booking reference<input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="NJ-ABC23" maxLength={8} /></label>
      <button className="btn">Track ride</button>
      <p><Link href="/book">No booking yet? Book a ride</Link></p>
    </form>
  );
}

export default function Track() {
  const ref = useSearchParams().get("ref");
  return ref ? <Ride key={ref} reference={ref} /> : <Find />;
}

"use client";
// The booking form, used by passengers online and by the dispatcher for phone calls.
import { useState } from "react";
import { PLACES, place } from "../lib/city";
import { CLASSES, fare, guestError, miles, minutes, money, type ClassId, type Settings } from "../lib/rules";
import { api } from "../lib/api";

export function PlaceSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>Choose a place</option>
        {PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  );
}

const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function TripForm({ settings, path, submit, trip, setTrip, onDone }: {
  settings: Settings; path: "book" | "admin/jobs"; submit: string;
  trip: { pickup: string; dropoff: string }; setTrip: (t: { pickup: string; dropoff: string }) => void; onDone: (ref: string) => void;
}) {
  // A car chosen on the home page comes in the address.
  const [cls, setCls] = useState<ClassId>(() => CLASSES.find((c) => c.id === new URLSearchParams(location.search).get("car"))?.id ?? "saloon");
  const [pax, setPax] = useState(1);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState(() => local(Date.now() + 3_600_000));
  const [now] = useState(() => Date.now());
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { pickup, dropoff } = trip;
  const ready = !!place(pickup) && !!place(dropoff) && pickup !== dropoff;
  const due = later ? new Date(at).getTime() : now;
  const seats = CLASSES.find((c) => c.id === cls)!.seats;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const problem = !ready ? "Choose two different places." : later && !Number.isFinite(due) ? "Choose a date and time." : guestError(name, phone, note);
    if (problem) return setError(problem);
    setBusy(true); setError("");
    try {
      const { ref } = await api<{ ref: string }>("POST", path, { pickup, dropoff, cls, pax: Math.min(pax, seats), name, phone, note, due: later ? due : null });
      setName(""); setPhone(""); setNote("");
      onDone(ref);
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  return (
    <form className="trip" onSubmit={send} noValidate>
      <PlaceSelect label="Pickup" value={pickup} onChange={(v) => setTrip({ pickup: v, dropoff })} />
      <PlaceSelect label="Drop-off" value={dropoff} onChange={(v) => setTrip({ pickup, dropoff: v })} />
      <div className="seg wide" role="group" aria-label="When">
        <button type="button" aria-pressed={!later} onClick={() => setLater(false)}>Now</button>
        <button type="button" aria-pressed={later} onClick={() => setLater(true)}>Later</button>
      </div>
      {later && <label className="field">Pickup time (your local time)<input type="datetime-local" value={at} min={local(now + 11 * 60000)} max={local(now + 7 * 864e5)} onChange={(e) => setAt(e.target.value)} /></label>}
      <fieldset className="classes">
        <legend>Car</legend>
        {CLASSES.map((c) => (
          <label key={c.id} className={cls === c.id ? "on" : ""}>
            <input type="radio" name={`cls-${path}`} checked={cls === c.id} onChange={() => setCls(c.id)} />
            <span>{c.name}<small>{c.seats} seats</small></span>
            <b>{ready && Number.isFinite(due) ? money(fare(settings, pickup, dropoff, c.id, due)) : "—"}</b>
          </label>
        ))}
      </fieldset>
      <label className="field">Passengers<select value={Math.min(pax, seats)} onChange={(e) => setPax(Number(e.target.value))}>{Array.from({ length: seats }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
      <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" placeholder="Demo name" /></label>
      <label className="field">Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} inputMode="tel" autoComplete="off" placeholder="07700 900123" /></label>
      <label className="field">Note for the driver (optional)<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></label>
      {ready && <p className="muted">{miles(pickup, dropoff)} miles · about {minutes(miles(pickup, dropoff))} min</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? "Booking…" : submit}</button>
    </form>
  );
}

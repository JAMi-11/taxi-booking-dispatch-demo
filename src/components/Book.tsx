"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { place } from "../lib/city";
import { tripRoute, type Settings } from "../lib/rules";
import { useApi } from "../lib/api";
import MapView from "./MapView";
import TripForm from "./TripForm";

export default function Book() {
  const router = useRouter();
  const { data: settings, error } = useApi<Settings>("fares");
  const [trip, setTrip] = useState(() => {
    const q = new URLSearchParams(location.search);
    const from = q.get("from") ?? "", to = q.get("to") ?? "";
    return { pickup: place(from) ? from : "", dropoff: place(to) ? to : "" };
  });
  // Tapping the map fills the pickup first, then the drop-off.
  const tap = (id: string) => setTrip((t) => (!t.pickup || t.dropoff ? { pickup: id, dropoff: "" } : id === t.pickup ? t : { ...t, dropoff: id }));
  const ready = place(trip.pickup) && place(trip.dropoff) && trip.pickup !== trip.dropoff;
  return (
    <div className="split booking">
      <div className="panel">
        <h1>Book a ride</h1>
        <p className="muted">Choose from the lists, or tap two points on the map.</p>
        {error ? <p className="error" role="alert">{error}</p> : settings ? <TripForm settings={settings} path="book" submit="Confirm booking" trip={trip} setTrip={setTrip} onDone={(ref) => router.push(`/track?ref=${ref}`)} /> : <p>Loading…</p>}
      </div>
      <div className="mapbox tall"><MapView pickup={trip.pickup} dropoff={trip.dropoff} path={ready ? tripRoute(trip.pickup, trip.dropoff) : undefined} onPlace={tap} /></div>
    </div>
  );
}

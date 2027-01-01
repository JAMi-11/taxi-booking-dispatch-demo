"use client";
// The short booking form in the hero: two places and a car, with the fare straight away.
import { useState } from "react";
import { CLASSES, fare, miles, minutes, money, type ClassId } from "../lib/rules";
import ClientOnly from "./ClientOnly";
import { PlaceSelect } from "./TripForm";
import { useFares } from "./useFares";

function Form() {
  const [pickup, setPickup] = useState("station");
  const [dropoff, setDropoff] = useState("airport");
  const [cls, setCls] = useState<ClassId>("saloon");
  const [now] = useState(() => Date.now());
  const fares = useFares();
  const same = pickup === dropoff;
  return (
    <>
      <PlaceSelect label="Pickup" value={pickup} onChange={setPickup} />
      <PlaceSelect label="Drop-off" value={dropoff} onChange={setDropoff} />
      <div className="seg wide" role="group" aria-label="Car">
        {CLASSES.map((c) => <button type="button" key={c.id} aria-pressed={cls === c.id} onClick={() => setCls(c.id)}>{c.name}</button>)}
      </div>
      {same ? <p role="alert">Choose two different places.</p> : (
        <>
          <p className="quick-price" aria-live="polite"><b>{money(fare(fares, pickup, dropoff, cls, now))}</b><span>{miles(pickup, dropoff)} miles · about {minutes(miles(pickup, dropoff))} min</span></p>
          {/* A full page load: the booking page reads the trip from the address. */}
          <a className="btn" href={`/book?from=${pickup}&to=${dropoff}&car=${cls}`}>Book this trip</a>
        </>
      )}
    </>
  );
}

export default function QuickBook() {
  return <div className="quick panel"><ClientOnly><Form /></ClientOnly></div>;
}

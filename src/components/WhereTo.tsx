"use client";
// "Where to?": pick a landmark and watch a car drive the real route from Piccadilly Station, with the fare.
import { useEffect, useMemo, useRef, useState } from "react";
import { along, place } from "../lib/city";
import { CLASSES, fare, miles, minutes, money, tripRoute } from "../lib/rules";
import ClientOnly from "./ClientOnly";
import MapView, { useMedia } from "./MapView";
import type { MapCar } from "./mapTypes";
import { useFares } from "./useFares";

const FROM = "station";
const PLACES = ["airport", "stadium", "etihad", "lowry", "university"];

function Trips() {
  const [to, setTo] = useState(PLACES[0]);
  const [now] = useState(() => Date.now());
  // The map is heavy, so it is fetched only when the visitor gets close to it.
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: "300px" });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const fares = useFares();
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const path = useMemo(() => tripRoute(FROM, to), [to]);
  const cars = useMemo<MapCar[]>(() => {
    // The whole drive is replayed in a few seconds, longer for a longer trip.
    const loop = Math.min(16000, Math.max(7000, path.length * 90));
    let start = 0;
    return [{ id: "show", cls: "saloon", paint: "#4a7be0", ring: "#ffb43a", moving: !still, at: () => along(path, still ? 0 : ((performance.now() - (start ||= performance.now())) % loop) / loop) }];
  }, [path, still]);

  return (
    <div className="split">
      <ul className="trips">
        {PLACES.map((id) => (
          <li key={id} className={id === to ? "on" : ""}>
            <button type="button" aria-pressed={id === to} onClick={() => setTo(id)}>
              <span>{place(id)!.name}<small>{miles(FROM, id)} miles · about {minutes(miles(FROM, id))} min</small></span>
              <b>{money(fare(fares, FROM, id, CLASSES[0].id, now))}</b>
            </button>
            {/* A full page load: the booking page reads the trip from the address. */}
            {id === to && <a className="btn small" href={`/book?from=${FROM}&to=${id}`}>Book this trip</a>}
          </li>
        ))}
      </ul>
      <div ref={box} className="mapbox">{near && <MapView pickup={FROM} dropoff={to} path={path} cars={cars} />}</div>
    </div>
  );
}

export default function WhereTo() {
  return <ClientOnly><Trips /></ClientOnly>;
}

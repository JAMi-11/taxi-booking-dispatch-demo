"use client";
// Polls the server and turns a job into a moving car on the map.
import { useEffect, useState } from "react";
import { along, NODES } from "../lib/city";
import { DRIVERS, progress, type Job } from "../lib/rules";
import { useApi } from "../lib/api";
import type { MapCar } from "./mapTypes";

/** Loads a path every few seconds while the tab is visible. `offset` corrects the visitor's clock to the server's. */
export function useLive<T extends { now: number }>(path: string | null, every = 3000) {
  const { data, error, reload, at } = useApi<T>(path);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reload(); }, every);
    return () => clearInterval(timer);
  }, [reload, every]);
  return { data, offset: data ? data.now - at : 0, error, reload };
}

/** A clock that ticks once a second, for countdowns. */
export function useNow(offset: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now + offset;
}

export function mapCar(driverId: string, node: number, job: Job | undefined, duty: boolean, offset: number): MapCar {
  const d = DRIVERS.find((x) => x.id === driverId)!;
  const n = DRIVERS.indexOf(d);
  return {
    id: driverId, cls: d.cls, label: d.name.split(" ")[0], paint: "#4a7be0",
    ring: job ? "#ffb43a" : duty ? "#4fd6c0" : "#6b7280",
    moving: !!job && ["enroute", "onboard"].includes(progress(job, Date.now() + offset).phase),
    at: () => {
      if (!job) return { x: NODES[node].x + ((n % 3) - 1) * 0.9, z: NODES[node].z + ((n % 2) - 0.5) * 1.6, angle: n };
      const p = progress(job, Date.now() + offset);
      return along(p.path, p.t);
    },
  };
}

export const clock = (ms: number) => new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(ms);
/** Time left in real seconds of this speeded-up demo. */
export const countdown = (ms: number) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)} min ${Math.ceil((ms % 60_000) / 1000) % 60} s` : `${Math.max(1, Math.ceil(ms / 1000))} s`);

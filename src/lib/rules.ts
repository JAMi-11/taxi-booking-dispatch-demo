// Fares, drivers and the life of a trip. The server and the pages both use these.
import { length, MILES_PER_UNIT, place, route, START } from "./city.ts";

export const CLASSES = [
  { id: "saloon", name: "Saloon", seats: 4, bags: 2, factor: 1, blurb: "Quiet, comfortable everyday rides." },
  { id: "estate", name: "Estate", seats: 4, bags: 4, factor: 1.2, blurb: "Extra boot space for airport runs." },
  { id: "mpv", name: "MPV", seats: 6, bags: 5, factor: 1.5, blurb: "Six seats for families and teams." },
] as const;
export type ClassId = (typeof CLASSES)[number]["id"];
export const carClass = (c: string) => CLASSES.find((x) => x.id === c);

export type Settings = { base: number; perMile: number; minFare: number; night: number; airport: number; auto: boolean };
export const DEFAULTS: Settings = { base: 3.5, perMile: 2.4, minFare: 7, night: 20, airport: 3, auto: true };

export const DRIVERS = [
  { id: "d1", name: "Sam Whitlock", cls: "saloon", plate: "DEMO 01", node: START[0] },
  { id: "d2", name: "Ayesha Rahman", cls: "estate", plate: "DEMO 02", node: START[1] },
  { id: "d3", name: "Marek Nowak", cls: "mpv", plate: "DEMO 03", node: START[2] },
  { id: "d4", name: "Joanne Pryce", cls: "saloon", plate: "DEMO 04", node: START[3] },
  { id: "d5", name: "Tariq Aziz", cls: "saloon", plate: "DEMO 05", node: START[4] },
  { id: "d6", name: "Elena Costa", cls: "estate", plate: "DEMO 06", node: START[5] },
  { id: "d7", name: "Daniel Mensah", cls: "mpv", plate: "DEMO 07", node: START[6] },
  { id: "d8", name: "Priya Nair", cls: "saloon", plate: "DEMO 08", node: START[7] },
] as const satisfies readonly { id: string; name: string; cls: ClassId; plate: string; node: number }[];
export const driver = (d: string) => DRIVERS.find((x) => x.id === d);

/** A driver can take a job if the car holds the party; a saloon booking may be upgraded. */
export const fits = (carId: string, job: { cls: string; pax: number }) =>
  carClass(carId)!.seats >= job.pax && (job.cls === "saloon" || job.cls === carId);

export const UNITS_PER_SECOND = 17; // demo speed: roughly 20 times faster than real driving
export const BOARDING_MS = 5000;
export const ASSIGN_WINDOW_MS = 30 * 60_000;
export const AUTO_DELAY_MS = 45_000;

export type Job = {
  id: number; ref: string; created: number; due: number; pickup: string; dropoff: string; cls: ClassId; pax: number;
  name: string; phone: string; note: string; fare: number; miles: number;
  status: "booked" | "assigned" | "completed" | "cancelled";
  driver: string | null; assigned: number | null; from_node: number | null; source: "online" | "phone" | "demo";
};

export const tripRoute = (pickup: string, dropoff: string) => route(place(pickup)!.node, place(dropoff)!.node);
export const miles = (pickup: string, dropoff: string) => Math.round(length(tripRoute(pickup, dropoff)) * MILES_PER_UNIT * 10) / 10;
export const minutes = (m: number) => Math.max(3, Math.round(m * 3));
/** A very short hop still takes a few seconds, so it can be watched. */
export const driveMs = (path: number[]) => Math.max(8000, (length(path) / UNITS_PER_SECOND) * 1000);

export const ukHour = (ms: number) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/London" }).format(ms));
export const isNight = (ms: number) => ukHour(ms) >= 22 || ukHour(ms) < 6;

export function fare(s: Settings, pickup: string, dropoff: string, cls: ClassId, due: number) {
  let total = Math.max(s.minFare, s.base + s.perMile * miles(pickup, dropoff)) * carClass(cls)!.factor;
  if (isNight(due)) total *= 1 + s.night / 100;
  if (pickup === "airport" || dropoff === "airport") total += s.airport;
  return Math.round(total * 100) / 100;
}
export const money = (n: number) => `£${n.toFixed(2)}`;

export type Phase = "booked" | "enroute" | "arrived" | "onboard" | "completed" | "cancelled";
export const PHASE_LABEL: Record<Phase, string> = { booked: "Finding a driver", enroute: "Driver on the way", arrived: "Driver at pickup", onboard: "On trip", completed: "Completed", cancelled: "Cancelled" };

/** Where an assigned job is right now. Positions are derived from time, never written tick by tick. */
export function progress(job: Job, now: number) {
  const trip = tripRoute(job.pickup, job.dropoff);
  if (job.status !== "assigned") return { phase: job.status as Phase, path: trip, t: job.status === "completed" ? 1 : 0, finish: 0, left: 0 };
  const approach = route(job.from_node!, place(job.pickup)!.node);
  const arrive = job.assigned! + driveMs(approach);
  const board = Math.max(arrive + BOARDING_MS, job.due);
  const finish = board + driveMs(trip);
  if (now < arrive) return { phase: "enroute" as Phase, path: approach, t: (now - job.assigned!) / (arrive - job.assigned!), finish, left: arrive - now };
  if (now < board) return { phase: "arrived" as Phase, path: trip, t: 0, finish, left: board - now };
  if (now < finish) return { phase: "onboard" as Phase, path: trip, t: (now - board) / (finish - board), finish, left: finish - now };
  return { phase: "completed" as Phase, path: trip, t: 1, finish, left: 0 };
}

export const cleanPhone = (p: string) => p.replace(/[^\d+]/g, "");
export function guestError(name: unknown, phone: unknown, note: unknown) {
  if (typeof name !== "string" || name.trim().length < 2 || name.length > 60) return "Enter your name (2 to 60 characters).";
  if (typeof phone !== "string" || !/^\+?\d{7,15}$/.test(cleanPhone(phone))) return "Enter a phone number, for example 07700 900123.";
  if (typeof note !== "string" || note.length > 200) return "Keep the note under 200 characters.";
  return null;
}

export type Car = { id: string; node: number; duty: number };

/** Free, on-duty drivers who suit the job, nearest first. */
export function candidates(job: Job, jobs: Job[], cars: Car[]) {
  const busy = new Set(jobs.filter((j) => j.status === "assigned").map((j) => j.driver));
  return cars.filter((c) => c.duty && !busy.has(c.id) && fits(driver(c.id)!.cls, job))
    .map((c) => ({ ...driver(c.id)!, ms: driveMs(route(c.node, place(job.pickup)!.node)) })).sort((a, b) => a.ms - b.ms);
}

/** The first waiting job that someone can take, so one job nobody suits does not hold up the rest. */
export function nextAssignment(waiting: Job[], jobs: Job[], cars: Car[]) {
  for (const job of waiting) {
    const best = candidates(job, jobs, cars)[0];
    if (best) return { job, driver: best.id };
  }
  return null;
}

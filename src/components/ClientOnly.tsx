"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Booking screens depend on today's date and the address bar, so they are not pre-rendered at build time. */
export default function ClientOnly({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return ready ? children : <p className="lead">Loading…</p>;
}

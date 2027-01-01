import { useEffect, useState } from "react";
import { DEFAULTS } from "../lib/rules";

/** The desk's current prices, with the standard ones until they arrive (or if they cannot). */
export function useFares() {
  const [fares, setFares] = useState(DEFAULTS);
  useEffect(() => { fetch("/api/quote").then((r) => (r.ok ? r.json() : DEFAULTS)).then(setFares).catch(() => {}); }, []);
  return fares;
}

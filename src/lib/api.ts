"use client";
import { useCallback, useEffect, useState } from "react";

let session: Promise<unknown> | null = null;

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, { method, headers: body === undefined ? {} : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw Object.assign(new Error(data?.error ?? "The server did not answer. Check your connection and try again."), { status: res.status });
  return data as T;
}

/** The first call creates the visitor's demo session, so the others wait for it instead of each creating one. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const start = () => (session ??= send("GET", "fares").catch((e) => { session = null; throw e; }));
  await start();
  return send<T>(method, path, body).catch(async (e) => {
    if (e.status !== 401) throw e;
    session = null; // the day-long session ran out while the page was open
    await start();
    return send<T>(method, path, body);
  });
}

/** Loads a GET path and reloads it on demand. Pass null to wait. */
export function useApi<T>(path: string | null) {
  const [state, set] = useState<{ path: string | null; data: T | null; error: string; at: number }>({ path: null, data: null, error: "", at: 0 });
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>("GET", path).then((data) => live && set({ path, data, error: "", at: Date.now() }), (e: Error) => live && set((s) => ({ path, data: s.path === path ? s.data : null, error: e.message, at: s.path === path ? s.at : 0 })));
    return () => { live = false; };
  }, [path, count]);
  const reload = useCallback(() => setCount((c) => c + 1), []);
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : "", at: state.at, reload };
}

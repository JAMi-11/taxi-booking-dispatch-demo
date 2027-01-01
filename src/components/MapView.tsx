"use client";
// One map, two views: the 3D city, or a flat plan for weak phones, no WebGL, or by choice.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EDGES, NODES, PLACES } from "../lib/city";
import { bounds } from "./frame";
import type { MapProps } from "./mapTypes";
import { useWebgl } from "./useWebgl";

// All roads as two shapes, so the browser is not handed thousands of separate lines.
const roads = (main: number) => EDGES.filter((e) => e[2] === main).map(([a, b]) => `M${NODES[a].x} ${NODES[a].z}L${NODES[b].x} ${NODES[b].z}`).join("");
const MAIN = roads(1), SIDE = roads(0);

const City3D = dynamic(() => import("./three/City3D"), { ssr: false, loading: () => <p className="loading">Building the city…</p> });

export function useMedia(query: string) {
  return useSyncExternalStore((change) => { const m = matchMedia(query); m.addEventListener("change", change); return () => m.removeEventListener("change", change); }, () => matchMedia(query).matches, () => false);
}

function Map2D({ cars = [], path, pickup, dropoff, selected, onCar, onPlace }: MapProps) {
  const dots = useRef(new Map<string, SVGGElement>());
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      for (const c of cars) { const p = c.at(); dots.current.get(c.id)?.setAttribute("transform", `translate(${p.x} ${p.z})`); }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [cars]);
  const name = (id?: string) => PLACES.find((p) => p.id === id);
  // Framed once per trip, so the map does not creep while cars move.
  const trip = `${pickup}|${dropoff}|${path?.join() ?? ""}`;
  const [view, setView] = useState({ trip: "", box: bounds() });
  if (view.trip !== trip) setView({ trip, box: bounds(path, pickup, dropoff, onPlace ? [] : cars.map((c) => c.at())) });
  const { box } = view;
  // Sizes below are in shares of the visible width, so dots and names look the same at every zoom.
  const unit = Math.max(box.w, box.d * 1.4, 150) / 100;
  const width = unit * 124, height = Math.max(box.d + unit * 24, width / 1.6);
  const left = box.x + box.w / 2 - width / 2, top = box.z + box.d / 2 - height / 2;
  return (
    <svg className="map2d" viewBox={`${left} ${top} ${width} ${height}`} role="group" aria-label="Map of central Manchester">
      <path d={SIDE} fill="none" stroke="#222c44" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d={MAIN} fill="none" stroke="#3a4868" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {path && path.length > 1 && <polyline className="dash" points={path.map((n) => `${NODES[n].x},${NODES[n].z}`).join(" ")} fill="none" stroke="#4fd6c0" strokeWidth="3.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {PLACES.map((p) => {
        const on = p.id === pickup ? "#ffb43a" : p.id === dropoff ? "#4fd6c0" : null;
        const x = NODES[p.node].x;
        return (
          <g key={p.id} transform={`translate(${x} ${NODES[p.node].z})`} className={onPlace ? "spot" : undefined}
            {...(onPlace && { role: "button", tabIndex: 0, "aria-label": p.name, onClick: () => onPlace(p.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlace(p.id); } } })}>
            <title>{p.name}</title>
            <circle r={unit * 2.2} fill="transparent" />
            <circle r={unit * (on ? 1.6 : 0.9)} fill={on ?? "#c3cde6"} />
            {on && <text y={-unit * 2.6} style={{ fontSize: unit * 3 }} textAnchor={x > left + width * 0.66 ? "end" : x < left + width * 0.33 ? "start" : "middle"}>{name(p.id)!.name}</text>}
          </g>
        );
      })}
      {cars.map((c) => (
        <g key={c.id} ref={(el) => { if (el) dots.current.set(c.id, el); else dots.current.delete(c.id); }} onClick={onCar && (() => onCar(c.id))} className={onCar ? "spot" : undefined}>
          <circle r={unit * (selected === c.id ? 2 : 1.4)} fill={c.ring} stroke="#fff" strokeWidth={unit * (selected === c.id ? 0.5 : 0.2)} />
          {c.label && selected === c.id && <text y={unit * 4.6} style={{ fontSize: unit * 3 }} textAnchor="middle">{c.label}</text>}
        </g>
      ))}
    </svg>
  );
}

export default function MapView(props: MapProps) {
  const webgl = useWebgl();
  const light = useMedia("(max-width: 820px), (pointer: coarse)");
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const [flat, setFlat] = useState(false);
  const show3d = webgl && !flat;
  return (
    <div className="mapview">
      {show3d ? <City3D {...props} light={light} still={still} /> : <Map2D {...props} />}
      <p className="osm">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>
      {webgl && (
        <div className="seg" role="group" aria-label="Map view">
          <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>3D</button>
          <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>2D</button>
        </div>
      )}
    </div>
  );
}

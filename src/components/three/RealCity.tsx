"use client";
// Home page only: central Manchester from OpenStreetMap, in metres (x east, z south).
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type CityMap = { buildings: number[][]; roads: number[][]; water: number[][]; rivers: number[][]; parks: number[][]; route: number[]; metres: number };

export function useCityMap() {
  const [map, setMap] = useState<CityMap | null>(null);
  useEffect(() => {
    // If the file cannot be loaded the car still drives in an empty studio.
    fetch("/map/manchester.json").then((r) => (r.ok ? r.json() : null)).then(setMap).catch(() => {});
  }, []);
  return map;
}

const pairs = (flat: number[], from = 0) => {
  const out: THREE.Vector2[] = [];
  for (let i = from; i < flat.length; i += 2) out.push(new THREE.Vector2(flat[i], flat[i + 1]));
  return out;
};

function geometry(position: number[], uv?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// A flat strip along a line. Round caps at each bend hide the gaps between segments.
export function ribbon(line: THREE.Vector2[], width: number, y: number) {
  const pos: number[] = [], half = width / 2;
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => pos.push(ax, y, az, bx, y, bz, cx, y, cz);
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], len = a.distanceTo(b) || 1;
    const nx = (-(b.y - a.y) / len) * half, nz = ((b.x - a.x) / len) * half;
    tri(a.x + nx, a.y + nz, b.x + nx, b.y + nz, b.x - nx, b.y - nz);
    tri(a.x + nx, a.y + nz, b.x - nx, b.y - nz, a.x - nx, a.y - nz);
    for (let k = 0; k < 8; k++) {
      const p = (k / 8) * Math.PI * 2, q = ((k + 1) / 8) * Math.PI * 2;
      tri(b.x, b.y, b.x + Math.cos(q) * half, b.y + Math.sin(q) * half, b.x + Math.cos(p) * half, b.y + Math.sin(p) * half);
    }
  }
  return geometry(pos);
}

function areas(shapes: number[][], y: number) {
  const pos: number[] = [];
  for (const s of shapes) {
    const pts = pairs(s);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) {
      // Wind every triangle so that it faces up.
      const [p, q, r] = [pts[a], pts[b], pts[c]];
      const up = (q.y - p.y) * (r.x - p.x) - (q.x - p.x) * (r.y - p.y) > 0;
      for (const v of up ? [p, q, r] : [p, r, q]) pos.push(v.x, y, v.y);
    }
  }
  return geometry(pos);
}

function walls(buildings: number[][]) {
  const pos: number[] = [], uv: number[] = [];
  for (const b of buildings) {
    const h = b[0], pts = pairs(b, 1);
    let u = (Math.abs(b[1] * 7) % 8) / 8; // each building starts its windows somewhere else
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], w = p.distanceTo(q) / 28, v = h / 25.6;
      pos.push(p.x, 0, p.y, q.x, 0, q.y, q.x, h, q.y, p.x, 0, p.y, q.x, h, q.y, p.x, h, p.y);
      uv.push(u, 0, u + w, 0, u + w, v, u, 0, u + w, v, u, v);
      u += w;
    }
  }
  return geometry(pos, uv);
}

// 8 x 8 windows covering 28 m x 25.6 m, a few of them lit.
function windows() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 256);
  let seed = 11;
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 8; y++) {
      seed = (seed * 48271) % 2147483647;
      const n = seed % 100;
      g.fillStyle = n < 14 ? "#ffcf8a" : n < 20 ? "#bcd6ff" : n < 40 ? "#2a2c33" : "#10131c";
      g.fillRect(x * 32 + 7, y * 32 + 7, 18, 20);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roofs(buildings: number[][]) {
  const pos: number[] = [];
  for (const b of buildings) {
    const pts = pairs(b, 1);
    for (const corners of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of corners) pos.push(pts[i].x, b[0], pts[i].y);
  }
  return geometry(pos);
}

/** `heightScale` flattens the buildings when the map is drawn small, without squashing the thin ground layers together. */
export default function RealCity({ map, heightScale = 1 }: { map: CityMap; heightScale?: number }) {
  const parts = useMemo(() => {
    const streets = (min: number, max: number, extra: number, y: number) =>
      mergeGeometries(map.roads.filter((r) => r[0] >= min && r[0] < max).map((r) => ribbon(pairs(r, 1), r[0] + extra, y)));
    return {
      walls: walls(map.buildings), roofs: roofs(map.buildings),
      kerbs: streets(7, 99, 3, 0.02), roads: streets(7, 99, 0, 0.05), lanes: streets(0, 7, 0, 0.035),
      water: areas(map.water, 0.03), rivers: mergeGeometries(map.rivers.map((r) => ribbon(pairs(r), 9, 0.031))),
      parks: areas(map.parks, 0.015), light: windows(),
    };
  }, [map]);
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts]);

  return (
    <group>
      <mesh geometry={parts.walls} scale-y={heightScale}><meshStandardMaterial color="#1a2236" emissive="#ffffff" emissiveMap={parts.light} emissiveIntensity={0.85} roughness={0.8} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={parts.roofs} scale-y={heightScale}><meshStandardMaterial color="#2d3858" roughness={0.9} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={parts.kerbs}><meshStandardMaterial color="#2b3247" roughness={0.95} /></mesh>
      <mesh geometry={parts.roads}><meshStandardMaterial color="#10141f" roughness={0.45} metalness={0.3} /></mesh>
      <mesh geometry={parts.lanes}><meshStandardMaterial color="#1b2132" roughness={0.9} /></mesh>
      <mesh geometry={parts.parks}><meshStandardMaterial color="#10261f" roughness={1} /></mesh>
      <mesh geometry={parts.water}><meshStandardMaterial color="#0c2240" roughness={0.15} metalness={0.6} /></mesh>
      <mesh geometry={parts.rivers}><meshStandardMaterial color="#0c2240" roughness={0.15} metalness={0.6} /></mesh>
    </group>
  );
}

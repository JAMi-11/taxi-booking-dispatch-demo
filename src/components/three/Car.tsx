"use client";
// Original, unbranded car bodies, lofted from a few side-profile points per class.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { ClassId } from "../../lib/rules";

type Key = [z: number, value: number];
type Shape = { top: Key[]; width: Key[]; roof: Key[]; paintFrom: number; paintTo: number; pillars: number[] };

const WIDTH: Key[] = [[-2.35, 0.7], [-2.15, 0.9], [-1.4, 1], [1.3, 0.99], [2.05, 0.9], [2.35, 0.62]];
export const SHAPES: Record<ClassId, Shape> = {
  saloon: {
    top: [[-2.35, 0.78], [-2.2, 0.98], [-1.5, 1.05], [0, 1.03], [1.0, 0.98], [1.7, 0.86], [2.2, 0.72], [2.35, 0.55]],
    roof: [[-1.65, 1.04], [-1.0, 1.45], [-0.45, 1.6], [0.25, 1.59], [0.65, 1.47], [1.35, 0.98]],
    width: WIDTH, paintFrom: -1.15, paintTo: 0.55, pillars: [-0.25],
  },
  estate: {
    top: [[-2.35, 0.9], [-2.2, 1.08], [-1.5, 1.08], [0, 1.04], [1.0, 0.98], [1.7, 0.86], [2.2, 0.72], [2.35, 0.55]],
    roof: [[-2.25, 1.06], [-2.0, 1.55], [-1.2, 1.66], [0.2, 1.63], [0.65, 1.5], [1.35, 0.98]],
    width: WIDTH, paintFrom: -2.0, paintTo: 0.55, pillars: [-0.2, -1.25],
  },
  mpv: {
    top: [[-2.35, 1.0], [-2.2, 1.14], [-1.0, 1.14], [0.8, 1.1], [1.7, 0.96], [2.2, 0.8], [2.35, 0.6]],
    roof: [[-2.3, 1.12], [-2.15, 1.94], [-1.0, 2.04], [0.5, 2.0], [1.0, 1.82], [1.9, 0.92]],
    width: WIDTH, paintFrom: -2.15, paintTo: 0.85, pillars: [0.15, -1.05],
  },
};

const WHEEL_Z = 1.48, WHEEL_R = 0.44;

function sample(keys: Key[], z: number) {
  if (z <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [z1, v1] = keys[i];
    if (z > z1) continue;
    const [z0, v0] = keys[i - 1];
    const before = keys[i - 2] ?? keys[i - 1], after = keys[i + 1] ?? keys[i];
    const t = (z - z0) / (z1 - z0), t2 = t * t, t3 = t2 * t;
    const m0 = ((v1 - before[1]) / (z1 - before[0])) * (z1 - z0), m1 = ((after[1] - v0) / (after[0] - z0)) * (z1 - z0);
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1;
  }
  return keys[keys.length - 1][1];
}

type Section = (z: number) => { w: number; lo: number; hi: number; taper: number; square: number };

/** The point at angle a on the cross-section at z, optionally lifted just off the surface. */
function point(section: Section, z: number, a: number, lift = 0): [number, number, number] {
  const s = section(z), c = Math.cos(a), n = Math.sin(a), mid = (s.lo + s.hi) / 2, half = Math.max(0.005, (s.hi - s.lo) / 2);
  const x = Math.sign(c) * Math.abs(c) ** s.square * s.w * (1 - s.taper * Math.max(0, n));
  return [x + Math.sign(c) * lift, mid + Math.sign(n) * Math.abs(n) ** s.square * half + n * lift, z];
}

function build(pos: number[], index: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A skin stretched over rounded cross-sections, capped at both ends. */
function loft(from: number, to: number, section: Section) {
  const N = 72, M = 40, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= N; i++)
    for (let j = 0; j < M; j++) pos.push(...point(section, from + ((to - from) * i) / N, (j / M) * Math.PI * 2));
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + ((j + 1) % M);
      index.push(a, b, a + M, b, b + M, a + M);
    }
  for (const [ring, z, flip] of [[0, from, true], [N, to, false]] as const) {
    const s = section(z), centre = pos.length / 3;
    pos.push(0, (s.lo + s.hi) / 2, z);
    for (let j = 0; j < M; j++) {
      const a = ring * M + j, b = ring * M + ((j + 1) % M);
      index.push(centre, flip ? b : a, flip ? a : b);
    }
  }
  return build(pos, index);
}

/** A strip lying on a lofted surface (lamps, pillars, seams), mirrored to both sides. */
function patch(section: Section, z0: number, z1: number, a0: number | ((z: number) => number), a1: number | ((z: number) => number), lift = 0.012) {
  const N = 24, M = 10, pos: number[] = [], index: number[] = [];
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const z = z0 + ((z1 - z0) * i) / N, from = typeof a0 === "number" ? a0 : a0(z), to = typeof a1 === "number" ? a1 : a1(z);
      for (let j = 0; j <= M; j++) {
        const [x, y] = point(section, z, from + ((to - from) * j) / M, lift);
        pos.push(x * side, y, z);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const a = start + i * (M + 1) + j, b = a + M + 1;
        if (side > 0) index.push(a, a + 1, b, a + 1, b + 1, b);
        else index.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  return build(pos, index);
}

type Parts = Record<"body" | "glass" | "roof" | "pillars" | "lamps" | "tails" | "seams" | "chrome", THREE.BufferGeometry[]>;
const cache = new Map<ClassId, Parts>();
function geometry(cls: ClassId) {
  let g = cache.get(cls);
  if (g) return g;
  const s = SHAPES[cls];
  const arch = (z: number) => Math.max(...[-WHEEL_Z, WHEEL_Z].map((w) => { const d = Math.abs(z - w), r = WHEEL_R + 0.09; return d < r ? WHEEL_R + Math.sqrt(r * r - d * d) : 0; }));
  const body: Section = (z) => ({ w: sample(s.width, z), lo: Math.max(0.3, arch(z)), hi: sample(s.top, z), taper: 0.1, square: 0.3 });
  const glass: Section = (z) => ({ w: sample(s.width, z) * 0.9, lo: sample(s.top, z) - 0.12, hi: sample(s.roof, z), taper: 0.22, square: 0.34 });
  const roof: Section = (z) => ({ w: sample(s.width, z) * 0.715, lo: sample(s.roof, z) - 0.09, hi: sample(s.roof, z) + 0.025, taper: 0.05, square: 0.4 });
  const [a, b] = [s.roof[0][0], s.roof[s.roof.length - 1][0]];
  // The angle on the glass that sits `above` units over the waistline.
  const waist = (above: number) => (z: number) => {
    const c = glass(z), n = Math.max(-1, Math.min(1, (sample(s.top, z) + above - (c.lo + c.hi) / 2) / Math.max(0.005, (c.hi - c.lo) / 2)));
    return Math.sign(n) * Math.asin(Math.abs(n) ** (1 / c.square));
  };
  cache.set(cls, (g = {
    body: [loft(-2.35, 2.35, body)],
    glass: [loft(a, b, glass)],
    roof: [loft(s.paintFrom, s.paintTo, roof)],
    pillars: s.pillars.map((z) => patch(glass, z - 0.05, z + 0.05, waist(0), 1.15)),
    lamps: [patch(body, 2.08, 2.32, 0.18, 0.62)],
    tails: [patch(body, -2.34, -2.17, 0.15, 0.75)],
    seams: [...[0.85, -0.2, -1.12].map((z) => patch(body, z - 0.008, z + 0.008, -0.75, 0.45, 0.004)), ...[0.0, -0.95].map((z) => patch(body, z - 0.08, z + 0.08, 0.16, 0.2, 0.014))],
    chrome: [patch(glass, a + 0.3, b - 0.22, waist(0.01), waist(0.045), 0.008)],
  }));
  return g;
}

function Wheel({ x, z, spin }: { x: number; z: number; spin: React.RefObject<THREE.Group[]> }) {
  return (
    <group position={[x, WHEEL_R, z]}>
      <group ref={(g) => { if (g && !spin.current.includes(g)) spin.current.push(g); }}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.3, 32]} />
          <meshStandardMaterial color="#0b0c0f" roughness={0.85} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[Math.sign(x) * 0.155, 0, 0]}>
          <cylinderGeometry args={[0.29, 0.29, 0.02, 32]} />
          <meshStandardMaterial color="#1b1e25" metalness={0.9} roughness={0.35} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[Math.sign(x) * 0.17, 0, 0]}>
          <torusGeometry args={[0.28, 0.025, 8, 36]} />
          <meshStandardMaterial color="#d9dde5" metalness={1} roughness={0.2} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} rotation={[(i / 5) * Math.PI * 2, 0, 0]} position={[Math.sign(x) * 0.17, 0, 0]}>
            <boxGeometry args={[0.025, 0.54, 0.06]} />
            <meshStandardMaterial color="#c4c9d3" metalness={1} roughness={0.25} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** speed turns the wheels; paint can change at any time and fades to the new colour. */
export default function Car({ cls, paint = "#1c2742", speed = 0, ...rest }: { cls: ClassId; paint?: string; speed?: number } & React.ComponentProps<"group">) {
  const g = geometry(cls), s = SHAPES[cls];
  const spin = useRef<THREE.Group[]>([]);
  const material = useMemo(() => new THREE.MeshPhysicalMaterial({ metalness: 0.65, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }), []);
  const target = useMemo(() => new THREE.Color(paint), [paint]);
  const painted = useRef(false);
  useFrame((_, dt) => {
    if (!painted.current) { material.color.copy(target); painted.current = true; } else material.color.lerp(target, Math.min(1, dt * 6));
    if (speed) for (const w of spin.current) w.rotation.x += dt * speed;
  });
  const tail = sample(s.top, -2.2);
  return (
    <group {...rest}>
      <mesh geometry={g.body[0]} material={material} />
      <mesh geometry={g.glass[0]}>
        <meshPhysicalMaterial color="#06090f" metalness={0.4} roughness={0.04} clearcoat={1} />
      </mesh>
      <mesh geometry={g.roof[0]} material={material} />
      {g.pillars.map((p, i) => <mesh key={i} geometry={p} material={material} />)}
      {g.lamps.map((p, i) => <mesh key={i} geometry={p}><meshStandardMaterial color="#fff" emissive="#dff1ff" emissiveIntensity={2.2} toneMapped={false} /></mesh>)}
      {g.tails.map((p, i) => <mesh key={i} geometry={p}><meshStandardMaterial color="#ff3040" emissive="#ff1a2c" emissiveIntensity={2} toneMapped={false} /></mesh>)}
      {g.seams.map((p, i) => <mesh key={i} geometry={p}><meshStandardMaterial color="#05070b" roughness={0.5} /></mesh>)}
      {g.chrome.map((p, i) => <mesh key={i} geometry={p}><meshStandardMaterial color="#cfd6e4" metalness={1} roughness={0.2} /></mesh>)}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh material={material} position={[side * 1.08, sample(s.top, 0.95) + 0.06, 0.95]}>
            <boxGeometry args={[0.22, 0.13, 0.2]} />
          </mesh>
          <mesh position={[side * 1.0, 0.36, 0]}>
            <boxGeometry args={[0.06, 0.12, 1.9]} />
            <meshStandardMaterial color="#10131a" roughness={0.6} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, tail - 0.17, -2.3]}>
        <boxGeometry args={[0.9, 0.045, 0.1]} />
        <meshStandardMaterial color="#ff3040" emissive="#ff1a2c" emissiveIntensity={2.5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.5, 2.33]}>
        <boxGeometry args={[0.8, 0.17, 0.06]} />
        <meshStandardMaterial color="#07090d" metalness={0.8} roughness={0.3} />
      </mesh>
      {[-1, 1].map((x) => [-WHEEL_Z, WHEEL_Z].map((z) => <Wheel key={`${x}${z}`} x={x * 0.86} z={z} spin={spin} />))}
    </group>
  );
}

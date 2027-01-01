"use client";
// The home page film: a car drives through Manchester, and scrolling lifts the camera up to the map.
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import RealCity, { ribbon, useCityMap, type CityMap } from "./RealCity";
import Sedan from "./Sedan";
import Studio from "./Studio";

const SPEED = 9; // metres per second

// Distance along the route -> point on the ground.
function track(flat: number[]) {
  const pts: THREE.Vector2[] = [], at: number[] = [0];
  for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = at[at.length - 1];
  const point = (d: number, out: THREE.Vector3) => {
    const s = THREE.MathUtils.clamp(d, 0, total);
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const k = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return out.set(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, 0, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k);
  };
  const box = new THREE.Box2().setFromPoints(pts), extent = box.getSize(new THREE.Vector2());
  return { pts, total, point, mid: box.getCenter(new THREE.Vector2()), size: Math.max(extent.x, extent.y * 1.6, 500) };
}

const vectors = () => ({ here: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), fwd: new THREE.Vector3(), low: new THREE.Vector3(), mid: new THREE.Vector3(), high: new THREE.Vector3(), look: new THREE.Vector3(), aim: new THREE.Vector3(), top: new THREE.Vector3(), lead: null as THREE.Vector3 | null });

function Film({ map, progress, still }: { map: CityMap | null; progress: React.RefObject<number>; still: boolean }) {
  // Before the map arrives the car rolls on a straight line.
  const road = useMemo(() => track(map?.route ?? [0, 0, 0, 2000]), [map]);
  const lines = useMemo(() => (map ? [ribbon(road.pts, 1, 0.12), ribbon(road.pts, 7, 0.13)] : null), [map, road]);
  const car = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const fleet = useRef<THREE.Group>(null);
  // Other cars on main roads, shown once the whole city is in view.
  const others = useMemo(() => {
    const main = map?.roads.filter((r) => r[0] >= 9 && r.length > 8 && Math.abs(r[1]) < 500 && Math.abs(r[2]) < 350) ?? [];
    return main.length ? [0.07, 0.23, 0.41, 0.58, 0.76, 0.93].map((f) => main[Math.floor(f * main.length)]) : [];
  }, [map]);
  const near = useRef<THREE.MeshBasicMaterial>(null);
  const thick = useRef<THREE.MeshBasicMaterial>(null);
  const travelled = useRef(60);
  const eased = useRef(0);
  const scratch = useRef<ReturnType<typeof vectors> | null>(null);
  useEffect(() => { scratch.current = null; travelled.current = 60; }, [road]);

  useFrame(({ camera, size, scene }, dt) => {
    const step = Math.min(dt, 0.05), v = (scratch.current ??= vectors());
    if (!still) {
      const next = 40 + ((travelled.current - 40 + SPEED * step) % Math.max(1, road.total - 80));
      if (next < travelled.current) v.lead = null; // the loop restarted: cut, do not fly back across the city
      travelled.current = next;
    }
    const s = travelled.current;
    road.point(s, v.here);
    road.point(s + 4, v.a);
    road.point(s - 4, v.b);
    v.fwd.subVectors(v.a, v.b).normalize();
    car.current!.position.copy(v.here);
    car.current!.rotation.y = Math.atan2(v.fwd.x, v.fwd.z);

    eased.current = THREE.MathUtils.damp(eased.current, progress.current, 5, dt);
    const p = eased.current * 2, narrow = Math.max(1, 1.15 / (size.width / size.height));
    // Shot 1: ahead of the car and a little to its right. Taken from the route, so the camera stays over the road.
    road.point(s + 10 * Math.min(narrow, 1.4), v.low);
    v.low.x += -v.fwd.z * 3;
    v.low.z += v.fwd.x * 3;
    v.low.y = 2.4 * narrow;
    // The camera trails a little, so corners turn smoothly.
    if (!v.lead) v.lead = v.low.clone();
    v.lead.lerp(v.low, 1 - Math.exp(-3 * step));
    // Shot 2: behind and above. Shot 3: the whole centre.
    v.mid.copy(v.here).addScaledVector(v.fwd, -55 * narrow);
    v.mid.y = 75 * narrow;
    // Far enough back to hold the whole route, without a tall screen pushing the map into the fog.
    const height = road.size * Math.min(narrow, 2.1);
    v.high.set(road.mid.x, height * 1.25, road.mid.y + height * 0.65);
    const first = THREE.MathUtils.smoothstep(p, 0, 1), second = THREE.MathUtils.smoothstep(p, 1, 2);
    camera.position.copy(v.lead).lerp(v.mid, first).lerp(v.high, second);
    v.aim.copy(v.here).setY(0.7);
    v.top.set(road.mid.x, 0, road.mid.y);
    v.look.copy(v.aim).lerp(v.top, second);
    // The headline sits left on wide screens and below on phones, so the picture is shifted away from it.
    const wide = size.width > 900;
    const lens = camera as THREE.PerspectiveCamera;
    lens.near = Math.max(0.5, camera.position.y / 20); // keeps the flat ground layers from flickering
    const shift = (size.width < 1200 ? 0.27 : 0.18) + 0.07 * second;
    lens.setViewOffset(size.width, size.height, wide ? -shift * size.width : 0, wide ? 0 : 0.17 * size.height, size.width, size.height);
    // Haze close to the street, clear air from high up.
    const fog = scene.fog as THREE.Fog;
    fog.near = 300 + second * 3700;
    fog.far = 1800 + second * 8200;
    camera.lookAt(v.look);

    // From high up a real-size car is a dot, so a ring marks it and the route is drawn to it.
    const far = camera.position.distanceTo(v.here);
    ring.current!.position.set(v.here.x, 0.5, v.here.z);
    ring.current!.scale.setScalar(Math.max(1, far / 120));
    fleet.current?.children.forEach((c) => {
      c.scale.setScalar(far / 280);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = second;
    });
    (ring.current!.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.smoothstep(far, 30, 120);
    if (near.current) near.current.opacity = first * (1 - second) * 0.95;
    if (thick.current) thick.current.opacity = second * 0.95;
  });

  return (
    <>
      <group ref={car}>
        <Suspense fallback={null}><Sedan travelled={travelled} /></Suspense>
      </group>
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[2.6, 3.4, 48]} />
        <meshBasicMaterial color="#ffb43a" transparent depthWrite={false} depthTest={false} />
      </mesh>
      <group ref={fleet}>
        {others.map((r, i) => (
          <mesh key={i} position={[r[1], 1, r[2]]} rotation-x={-Math.PI / 2} renderOrder={2}>
            <circleGeometry args={[2.4, 24]} />
            <meshBasicMaterial color="#8fb8ff" transparent opacity={0} depthTest={false} depthWrite={false} fog={false} />
          </mesh>
        ))}
      </group>
      {lines?.map((g, i) => (
        <mesh key={i} geometry={g} renderOrder={1}><meshBasicMaterial ref={i ? thick : near} color="#4fd6c0" transparent opacity={0} depthTest={!i} depthWrite={!i} depthFunc={i ? THREE.LessEqualDepth : THREE.LessDepth} toneMapped={false} fog={false} /></mesh>
      ))}
    </>
  );
}

export default function HeroScene({ progress, light, still }: { progress: React.RefObject<number>; light: boolean; still: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const map = useCityMap();
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    seen.observe(wrap.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={wrap} className="hero-canvas" aria-hidden="true">
      <Canvas dpr={light ? [1, 1.25] : [1, 1.6]} camera={{ fov: 36, near: 0.5, far: 14000 }} frameloop={visible ? "always" : "never"}>
        <color attach="background" args={["#070b14"]} />
        <fog attach="fog" args={["#070b14", 500, 3400]} />
        <hemisphereLight args={["#8fb0ff", "#2a1c10", 1.3]} />
        <directionalLight position={[60, 120, 40]} intensity={1.4} color="#bcd0ff" />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
          <planeGeometry args={[5000, 5000]} />
          <meshStandardMaterial color="#0a0f1c" roughness={1} />
        </mesh>
        {map && <RealCity map={map} />}
        <Film map={map} progress={progress} still={still} />
        <Studio />
      </Canvas>
    </div>
  );
}

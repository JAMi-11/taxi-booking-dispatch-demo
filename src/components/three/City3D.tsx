"use client";
import { Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EDGES, NODES, PLACES, UNIT_METRES } from "../../lib/city";
import { bounds } from "../frame";
import RealCity, { ribbon, useCityMap } from "./RealCity";
import Car from "./Car";
import Label from "./Label";
import Studio from "./Studio";
import type { MapProps, MapCar } from "../mapTypes";

const metres = (n: number) => n / UNIT_METRES;

/** Makes a marker bigger the further the camera is, so it can still be seen with the whole city in view. */
function useGrow(per: number, most = 16) {
  const ref = useRef<THREE.Group>(null);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (ref.current) ref.current.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(ref.current.getWorldPosition(at)) / per, 1, most));
  });
  return ref;
}

function Town() {
  const map = useCityMap();
  // Every road out to the airport, under the detailed centre.
  const [main, side] = useMemo(() => [1, 0].map((kind) => mergeGeometries(EDGES.filter((e) => e[2] === kind).map(([a, b]) => ribbon([new THREE.Vector2(NODES[a].x, NODES[a].z), new THREE.Vector2(NODES[b].x, NODES[b].z)], kind ? 1.5 : 0.7, 0)))), []);
  // Ribbons shrink to nothing from high up, so hairlines of a fixed pixel width keep the streets sharp.
  const [mainLine, sideLine] = useMemo(() => [1, 0].map((kind) => EDGES.filter((e) => e[2] === kind).flatMap(([a, b]) => [[NODES[a].x, 0, NODES[a].z], [NODES[b].x, 0, NODES[b].z]] as [number, number, number][])), []);
  const lines = useRef<THREE.Group>(null);
  useFrame(({ camera }) => { if (lines.current) lines.current.visible = camera.position.y > 90; });
  return (
    <group>
      <group ref={lines}>
        <Line segments points={mainLine} color="#52679a" lineWidth={1.4} />
        <Line segments points={sideLine} color="#2b3756" lineWidth={1} />
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.2}>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#0a0f1c" roughness={0.95} />
      </mesh>
      <mesh geometry={main} position-y={-0.08}><meshBasicMaterial color="#2c3858" /></mesh>
      <mesh geometry={side} position-y={-0.1}><meshBasicMaterial color="#1c2438" /></mesh>
      {map && <group scale={[metres(1), 1, metres(1)]}><RealCity map={map} heightScale={metres(1.6)} /></group>}
    </group>
  );
}

/** A car that reads its own position every frame, so it moves smoothly between server updates. */
function Moving({ car, selected, onClick, labelled }: { car: MapCar; selected: boolean; onClick?: () => void; labelled: boolean }) {
  const group = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ camera }, dt) => {
    const g = group.current;
    if (!g) return;
    // Cars grow a little when seen from far away, and lose the status ring right up close.
    const far = camera.position.distanceTo(g.position);
    g.scale.setScalar(THREE.MathUtils.clamp(far / 55, 1, 36));
    if (ring.current) ring.current.visible = far > 14;
    const p = car.at();
    // Keep to the left, as in the UK.
    const x = p.x + Math.cos(p.angle) * 0.25, z = p.z - Math.sin(p.angle) * 0.25;
    if (!placed.current || Math.hypot(g.position.x - x, g.position.z - z) > 40) { g.position.set(x, 0, z); g.rotation.y = p.angle; placed.current = true; return; }
    const k = Math.min(1, dt * 10);
    g.position.x += (x - g.position.x) * k;
    g.position.z += (z - g.position.z) * k;
    g.rotation.y += Math.atan2(Math.sin(p.angle - g.rotation.y), Math.cos(p.angle - g.rotation.y)) * k;
  });
  return (
    <group ref={group} onClick={onClick && ((e) => { e.stopPropagation(); onClick(); })}>
      <Car cls={car.cls} paint={car.paint} speed={car.moving ? 8 : 0} scale={0.55} />
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.07}>
        <ringGeometry args={[1.5, selected ? 1.95 : 1.68, 40]} />
        <meshBasicMaterial color={selected ? "#ffffff" : car.ring} transparent opacity={0.9} toneMapped={false} />
      </mesh>
      {onClick && <mesh visible={false} position-y={1}><boxGeometry args={[2.6, 2.4, 3.4]} /></mesh>}
      {labelled && car.label && <Label position={[0, 2.6, 0]} text={car.label} />}
    </group>
  );
}

function Pin({ node, color, label, near }: { node: number; color: string; label: string; near?: MapCar }) {
  const tag = useRef<THREE.Group>(null);
  const head = useRef<THREE.Mesh>(null);
  const grow = useGrow(110);
  useFrame(({ clock }) => {
    if (head.current) head.current.position.y = 4.6 + Math.sin(clock.elapsedTime * 2.5) * 0.35;
    // The driver's name matters more than the pin's while the car is beside it.
    const p = near?.at();
    if (tag.current) tag.current.visible = !p || Math.hypot(p.x - NODES[node].x, p.z - NODES[node].z) > 7;
  });
  return (
    <group ref={grow} position={[NODES[node].x, 0, NODES[node].z]}>
      <mesh position-y={2.2}><cylinderGeometry args={[0.09, 0.09, 4.4, 8]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <mesh ref={head}><octahedronGeometry args={[0.85]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <group ref={tag}><Label position={[0, 7, 0]} text={label} /></group>
    </group>
  );
}

function Route({ path }: { path: number[] }) {
  const points = useMemo(() => path.map((n) => [NODES[n].x, 0.25, NODES[n].z] as [number, number, number]), [path]);
  const dash = useRef<React.ComponentRef<typeof Line>>(null);
  const solid = useRef<React.ComponentRef<typeof Line>>(null);
  const under = useRef<React.ComponentRef<typeof Line>>(null);
  useFrame(({ camera }, dt) => {
    if (!dash.current || !solid.current || !under.current) return;
    // From high up, dashes break into beads, so a plain line takes over.
    const far = camera.position.y > 90;
    dash.current.visible = !far;
    solid.current.visible = far;
    // Close up, the car must stay in front of the route; from high up, the two lines must not flicker.
    under.current.material.depthTest = dash.current.material.depthTest = !far;
    dash.current.material.dashOffset -= dt * 3;
  });
  if (points.length < 2) return null;
  return (
    <>
      {/* Solid, because a see-through line shows a bead at every joint. */}
      <Line ref={under} points={points} color="#1d5f5c" lineWidth={7} renderOrder={1} />
      <Line ref={solid} points={points} color="#8ff3e2" lineWidth={3} depthTest={false} renderOrder={2} />
      <Line ref={dash} position-y={0.12} points={points} color="#aefbee" lineWidth={3} renderOrder={2} dashed dashSize={1.2} gapSize={0.9} />
    </>
  );
}

function Spot({ node, name, onPick }: { node: number; name: string; onPick: () => void }) {
  const grow = useGrow(120);
  const [hover, setHover] = useState(false);
  return (
    <group ref={grow} position={[NODES[node].x, 0, NODES[node].z]} onClick={(e) => { e.stopPropagation(); onPick(); }}
      onPointerOver={() => { setHover(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}>
      {hover && <Label position={[0, 4, 0]} text={name} />}
      <mesh position-y={1}><sphereGeometry args={[0.9, 16, 16]} /><meshBasicMaterial color="#dbe4ff" toneMapped={false} /></mesh>
      <mesh visible={false} position-y={1}><sphereGeometry args={[2.6]} /></mesh>
    </group>
  );
}

function Camera({ follow, still, trip, box, steady }: { follow?: MapCar; still: boolean; trip: string; box: () => ReturnType<typeof bounds>; steady: boolean }) {
  const orbit = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const framed = useRef<string | null>(null);
  useFrame(({ camera, size }, dt) => {
    const o = orbit.current;
    if (!o) return;
    // A new trip brings the whole of it into view; otherwise show the centre.
    if (framed.current !== trip) {
      const { x, z, w, d } = box();
      // Far enough back that the area fits the view's width and depth (fov is 38 degrees).
      // Name tags are sized from the view's height, so the room left at the sides follows it.
      const far = 1.15 * Math.max(60, (w + 20) / 2 / (0.344 * (size.width / size.height) * Math.max(0.4, 1 - (size.height * 0.5) / size.width)), (d * 1.12 + 20) / 2 / 0.29);
      o.target.set(x + w / 2, 0, z + d / 2);
      // A chosen trip is read like a map: from nearly overhead with north at the top.
      if (trip) camera.position.set(o.target.x, far * 0.97, o.target.z + far * 0.25);
      else camera.position.set(o.target.x + far * 0.08, far * 0.78, o.target.z + far * 0.62);
      framed.current = trip;
    }
    if (follow) {
      const p = follow.at(), k = still ? 1 : Math.min(1, dt * 2.5);
      const dx = (p.x - o.target.x) * k, dz = (p.z - o.target.z) * k;
      o.target.x += dx; o.target.z += dz; camera.position.x += dx; camera.position.z += dz;
      const far = camera.position.distanceTo(o.target);
      if (far > 60) camera.position.lerp(o.target, still ? 1 - 60 / far : Math.min(1, dt * 1.5) * (1 - 60 / far));
    }
    // Nearer the ground the near plane comes closer; from high up it moves out, which stops flickering.
    const near = Math.max(0.5, camera.position.y / 40);
    if (Math.abs(camera.near - near) > near * 0.1) { camera.near = near; camera.updateProjectionMatrix(); }
    o.update();
  });
  return <OrbitControls ref={orbit} enableZoom={false} enablePan={false} minPolarAngle={0.25} maxPolarAngle={follow ? 0.55 : 1.1} autoRotate={!still && !follow && !steady && !trip} autoRotateSpeed={0.25} />;
}

export default function City3D({ cars = [], path, pickup, dropoff, selected, follow, onCar, onPlace, light = false, still = false }: MapProps & { light?: boolean; still?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    if (wrap.current) seen.observe(wrap.current);
    return () => seen.disconnect();
  }, []);
  const followed = cars.find((c) => c.id === follow);
  const trip = pickup && dropoff && pickup !== dropoff ? `${pickup},${dropoff}` : "";
  return (
    <div ref={wrap} className="city">
      <Canvas dpr={light ? [1, 1.25] : [1, 1.6]} camera={{ fov: 38, near: 1, far: 20000 }} frameloop={visible ? "always" : "never"}>
        <color attach="background" args={["#070b14"]} />
        <hemisphereLight args={["#a9c4ff", "#2a2012", 2.1]} />
        <directionalLight position={[30, 50, 20]} intensity={1.2} color="#bcd0ff" />
        <Town />
        {cars.map((c) => <Moving key={c.id} car={c} selected={selected === c.id} labelled={selected === c.id || follow === c.id} onClick={onCar && (() => onCar(c.id))} />)}
        {path && <Route path={path} />}
        {PLACES.map((p) => p.id === pickup ? <Pin key={p.id} node={p.node} color="#ffb43a" label={`Pickup · ${p.name}`} near={followed ?? cars.find((c) => c.id === selected)} />
          : p.id === dropoff ? <Pin key={p.id} node={p.node} color="#4fd6c0" label={`Drop-off · ${p.name}`} near={followed ?? cars.find((c) => c.id === selected)} />
          : onPlace && <Spot key={p.id} node={p.node} name={p.name} onPick={() => onPlace(p.id)} />)}
        <Camera follow={followed} still={still} steady={!!onPlace} trip={trip} box={() => bounds(trip ? path : undefined, trip ? pickup : undefined, trip ? dropoff : undefined, onPlace ? [] : cars.map((c) => c.at()))} />
        <Studio />
      </Canvas>
    </div>
  );
}


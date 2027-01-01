"use client";
import { ContactShadows } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import type { ClassId } from "../../lib/rules";
import { useViewer } from "../useViewer";
import Car from "./Car";
import Studio from "./Studio";

function Turntable({ cls, paint, view, still }: { cls: ClassId; paint: string; view: React.RefObject<{ turn: number }>; still: boolean }) {
  const car = useRef<THREE.Group>(null);
  const born = useRef({ cls, scale: 1 });
  const auto = useRef(0);
  useFrame(({ camera, size }, dt) => {
    if (!car.current) return;
    if (born.current.cls !== cls) born.current = { cls, scale: 0.86 };
    born.current.scale = THREE.MathUtils.damp(born.current.scale, 1, 7, dt);
    car.current.scale.setScalar(born.current.scale);
    if (!still) auto.current += dt * 0.18;
    car.current.rotation.y = THREE.MathUtils.damp(car.current.rotation.y, view.current.turn + auto.current, 8, dt);
    // Narrow screens need the camera further back to fit the whole car.
    const d = Math.max(1, 1.45 / (size.width / size.height));
    camera.position.set(0, 1.9 * d, 7.2 * d);
    camera.lookAt(0, 0.75, 0);
  });
  return (
    <>
      <group ref={car} rotation-y={view.current.turn}>
        <Car cls={cls} paint={paint} />
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
        <circleGeometry args={[3.4, 64]} />
        <meshStandardMaterial color="#0c111c" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <ringGeometry args={[3.25, 3.3, 96]} />
        <meshBasicMaterial color="#ffb43a" toneMapped={false} />
      </mesh>
      <ContactShadows position={[0, 0.01, 0]} scale={8} blur={2.2} opacity={0.75} far={2} resolution={512} />
    </>
  );
}

export default function Showroom({ cls, paint }: { cls: ClassId; paint: string }) {
  const { wrap, view, visible, still, drag } = useViewer();
  return (
    <div ref={wrap} className="showroom" {...drag} aria-label="3D view of the car. Drag, or use the left and right arrow keys, to turn it.">
      <Canvas dpr={[1, 1.75]} camera={{ fov: 32 }} frameloop={visible ? "always" : "never"} gl={{ antialias: true, alpha: true }}>
        <Turntable cls={cls} paint={paint} view={view} still={still} />
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 6, 3]} intensity={1.5} />
        <Studio />
      </Canvas>
    </div>
  );
}

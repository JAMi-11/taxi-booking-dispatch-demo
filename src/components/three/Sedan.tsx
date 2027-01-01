"use client";
// "Generic Sedan Car" by Márcio Meireles (CC BY 4.0), optimised. See public/models/CREDITS.txt.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const URL = "/models/sedan.glb";
const RADIUS = 0.34;
const WHEELS = ["wheel_Ft_L", "wheel_Ft_R", "wheel_Bk_L", "wheel_Bk_R"];
useGLTF.preload(URL, false, true);

// Soft round blob used for light glows and the shadow under the car.
function blob(inner: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, inner);
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export default function Sedan({ travelled }: { travelled: React.RefObject<number> }) {
  const { scene } = useGLTF(URL, false, true); // no Draco decoder from a third-party host
  const body = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    body.current!.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      // The paint texture is mid grey, so the tint goes above 1 to reach a deep blue.
      if (m?.name.startsWith("Car_Paint")) {
        m.color.setRGB(0.35, 0.85, 2.6);
        m.roughness = 0.32;
        m.metalness = 0.75;
      }
    });
  }, [scene]);
  const tex = useMemo(() => ({ shadow: blob("rgba(0,0,0,.85)"), white: blob("rgba(255,244,214,1)"), red: blob("rgba(255,40,30,1)") }), []);
  useFrame(() => {
    for (const n of WHEELS) {
      const wheel = body.current!.getObjectByName(n);
      if (wheel) wheel.rotation.x = travelled.current / RADIUS;
    }
  });

  const glow = (map: THREE.Texture, x: number, y: number, z: number, size: number) => (
    <sprite position={[x, y, z]} scale={[size, size, 1]}>
      <spriteMaterial map={map} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0.8} />
    </sprite>
  );
  return (
    <group>
      <group ref={body}><primitive object={scene} /></group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.08}>
        <planeGeometry args={[3.4, 6.4]} />
        <meshBasicMaterial map={tex.shadow} transparent depthWrite={false} />
      </mesh>
      {/* pool of light on the road ahead */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.09, 7]}>
        <planeGeometry args={[6, 11]} />
        <meshBasicMaterial map={tex.white} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.22} />
      </mesh>
      {glow(tex.white, 0.65, 0.66, 2.31, 0.26)}
      {glow(tex.white, -0.65, 0.66, 2.31, 0.26)}
      {glow(tex.red, 0.48, 0.9, -2.39, 0.3)}
      {glow(tex.red, -0.48, 0.9, -2.39, 0.3)}
    </group>
  );
}

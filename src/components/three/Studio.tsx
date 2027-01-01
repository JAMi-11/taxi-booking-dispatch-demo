"use client";
// Reflections built in the scene itself, so nothing is downloaded from another host.
import { Environment, Lightformer } from "@react-three/drei";

export default function Studio() {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer intensity={3} position={[0, 6, 0]} scale={[10, 2, 1]} rotation-x={Math.PI / 2} />
      <Lightformer intensity={2} position={[-7, 2, 2]} scale={[10, 1.2, 1]} rotation-y={Math.PI / 2} color="#ffb43a" />
      <Lightformer intensity={2.5} position={[7, 3, -1]} scale={[10, 1.5, 1]} rotation-y={-Math.PI / 2} color="#6fa8ff" />
      <Lightformer intensity={1.5} position={[0, 2, 8]} scale={[8, 3, 1]} />
      <Lightformer intensity={1} position={[0, 2, -8]} scale={[8, 1, 1]} rotation-y={Math.PI} />
    </Environment>
  );
}

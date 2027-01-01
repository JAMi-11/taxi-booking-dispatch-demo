"use client";
// A name tag drawn inside the 3D scene (a sprite), so no page elements have to be mounted and removed.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export default function Label({ text, position }: { text: string; position: [number, number, number] }) {
  const { texture, ratio } = useMemo(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    const font = "600 34px system-ui, sans-serif";
    g.font = font;
    c.width = Math.ceil(g.measureText(text).width) + 40;
    c.height = 60;
    g.font = font;
    g.fillStyle = "rgba(7,11,20,0.9)";
    g.beginPath();
    g.roundRect(1, 1, c.width - 2, 58, 29);
    g.fill();
    g.strokeStyle = "#3a4a72";
    g.stroke();
    g.fillStyle = "#eef2fb";
    g.textBaseline = "middle";
    g.fillText(text, 20, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { texture: t, ratio: c.width / c.height };
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  // Markers grow with distance; the tag keeps the same size on screen whatever it is attached to.
  const tag = useRef<THREE.Sprite>(null);
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const grown = tag.current?.parent?.getWorldScale(world).x || 1;
    tag.current?.scale.set((0.03 * ratio) / grown, 0.03 / grown, 1);
  });
  return (
    <sprite ref={tag} position={position} scale={[0.03 * ratio, 0.03, 1]} renderOrder={10}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} toneMapped={false} fog={false} />
    </sprite>
  );
}

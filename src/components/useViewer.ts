"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

// Drag and arrow keys turn the model; rendering pauses off screen.
export function useViewer() {
  const wrap = useRef<HTMLDivElement>(null);
  const view = useRef({ turn: -0.55 });
  const last = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [phone] = useState(() => matchMedia("(max-width: 820px), (pointer: coarse)").matches);
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    if (wrap.current) seen.observe(wrap.current);
    return () => seen.disconnect();
  }, []);

  const drag = {
    tabIndex: 0,
    role: "group",
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { last.current = e.clientX; },
    onPointerMove: (e: React.PointerEvent) => { if (last.current === null) return;
      // Capture only once it is clearly a drag, so a plain click still reaches the model.
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) { if (Math.abs(e.clientX - last.current) < 5) return; e.currentTarget.setPointerCapture(e.pointerId); }
      view.current.turn = THREE.MathUtils.euclideanModulo(view.current.turn + (e.clientX - last.current) * 0.01, Math.PI * 2); last.current = e.clientX; },
    onPointerUp: () => { last.current = null; },
    onPointerLeave: () => { last.current = null; },
    onPointerCancel: () => { last.current = null; },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "ArrowLeft") view.current.turn -= 0.2; if (e.key === "ArrowRight") view.current.turn += 0.2; },
  };
  return { wrap, view, visible, phone, still, drag };
}

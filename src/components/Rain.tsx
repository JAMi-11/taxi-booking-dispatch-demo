"use client";
import { useEffect, useRef } from "react";

export default function Rain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const g = canvas.getContext("2d")!;
    let frame = 0, last = 0, w = 0, h = 0;
    const drops = Array.from({ length: innerWidth <= 820 ? 45 : 220 }, () => ({ x: Math.random(), y: Math.random(), near: Math.random() }));
    const size = new ResizeObserver(() => { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; });
    size.observe(canvas);
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.clearRect(0, 0, w, h);
      g.strokeStyle = "#bcd4ff";
      // Two strokes for all the drops (far, then near) cost far less than one each.
      for (const near of [false, true]) {
        g.globalAlpha = near ? 0.24 : 0.13;
        g.lineWidth = near ? 1.4 : 0.8;
        g.beginPath();
        for (const d of drops) {
          if (d.near > 0.5 !== near) continue;
          d.y = (d.y + dt * (0.9 + d.near)) % 1;
          const x = d.x * w - d.y * 40, y = d.y * h;
          g.moveTo(x, y);
          g.lineTo(x - 3 - d.near * 3, y + 14 + d.near * 24);
        }
        g.stroke();
      }
      frame = requestAnimationFrame(draw);
    };
    // Only rains while the street is on screen.
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); if (e.isIntersecting) frame = requestAnimationFrame(draw); });
    seen.observe(canvas);
    return () => { cancelAnimationFrame(frame); seen.disconnect(); size.disconnect(); };
  }, []);
  return <canvas ref={ref} className="rain" />;
}

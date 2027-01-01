"use client";
/** A card that leans towards the pointer. */
export default function Tilt({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.transform = `perspective(900px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg) translateY(-4px)`;
  };
  return <article className={`tilt ${className}`} onPointerMove={lean} onPointerLeave={(e) => { e.currentTarget.style.transform = ""; }}>{children}</article>;
}

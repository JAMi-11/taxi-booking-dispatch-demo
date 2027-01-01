"use client";
import { useEffect } from "react";

/** Fades sections in as they arrive. Content stays visible if scripts or motion are off. */
export default function Reveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); } }), { threshold: 0.15 });
    document.querySelectorAll(".reveal").forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add("wait"); seen.observe(el); } });
    return () => seen.disconnect();
  }, []);
  return null;
}

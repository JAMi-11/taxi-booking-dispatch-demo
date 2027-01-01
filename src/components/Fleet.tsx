"use client";
/* eslint-disable @next/next/no-img-element */
// Each car drives in with turning wheels, then switches its lights on. Car images made with ChatGPT.
import { useEffect, useRef, useState } from "react";
import { CLASSES, type ClassId } from "../lib/rules";

// Positions in percent of the picture: rear and front wheel corners, and the headlight.
const ART: Record<ClassId, { wheels: [number, number][]; lamp: [number, number] }> = {
  saloon: { wheels: [[13.15, 66.36], [73.05, 66.36]], lamp: [6.2, 61.5] },
  estate: { wheels: [[13.41, 65.76], [73.11, 65.76]], lamp: [6.1, 57.5] },
  mpv: { wheels: [[13.74, 65.91], [76.24, 65.91]], lamp: [6.4, 56] },
};

export default function Fleet() {
  const [cls, setCls] = useState<ClassId>("saloon");
  const [inside, setInside] = useState(false);
  const [seen, setSeen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  // The car only sets off once its pictures are unpacked, or a slow phone stutters or misses the drive-in.
  const [ready, setReady] = useState("");
  const rig = useRef<HTMLDivElement>(null);
  const car = CLASSES.find((c) => c.id === cls)!;
  const art = ART[cls];

  useEffect(() => {
    // Wait until the section is on screen, or the drive-in happens unseen.
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setSeen(true); }, { threshold: 0.4 });
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || inside) return;
    let current = true;
    Promise.all([...rig.current!.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))).then(() => {
      if (!current) return;
      setReady(cls);
      // Fetch the other cars once this one is on its way.
      const size = matchMedia("(max-width: 820px)").matches ? "-sm" : "";
      for (const c of CLASSES) for (const file of [c.id + size, `${c.id}-wheel0`, `${c.id}-wheel1`]) new Image().src = `/img/fleet/${file}.webp`;
    });
    return () => { current = false; };
  }, [cls, seen, inside]);

  const tilt = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = stage.current!.getBoundingClientRect();
    stage.current!.style.setProperty("--px", String((e.clientX - r.left) / r.width - 0.5));
    stage.current!.style.setProperty("--py", String((e.clientY - r.top) / r.height - 0.5));
  };

  return (
    <div className="fleet">
      <div ref={stage} className="stage" onPointerMove={tilt} onPointerLeave={() => stage.current!.removeAttribute("style")}>
        {inside ? (
          <img key={cls} className="fleet-in" src={`/img/fleet/${cls}-in.webp`} alt={`Inside the ${car.name}`} width="1200" height="800" />
        ) : seen && (
          <div ref={rig} key={cls} className={ready === cls ? "rig" : "rig wait"}>
            <div className="road" />
            <div className="drive">
              <picture>
                <source media="(max-width: 820px)" srcSet={`/img/fleet/${cls}-sm.webp`} />
                <img className="body" src={`/img/fleet/${cls}.webp`} alt={`${car.name} in midnight blue, side view`} width="1536" height="660" />
              </picture>
              {art.wheels.map(([x, y], i) => <img key={i} className="wheel" src={`/img/fleet/${cls}-wheel${i}.webp`} alt="" style={{ left: `${x}%`, top: `${y}%` }} />)}
              <span className="lamp" style={{ left: `${art.lamp[0]}%`, top: `${art.lamp[1]}%` }} />
              <span className="sheen" style={{ maskImage: `url(/img/fleet/${cls}.webp)`, WebkitMaskImage: `url(/img/fleet/${cls}.webp)` }} />
            </div>
          </div>
        )}
      </div>
      <div className="fleet-side">
        <div className="seg wide" role="group" aria-label="Car type">
          {CLASSES.map((c) => <button type="button" key={c.id} aria-pressed={cls === c.id} onClick={() => setCls(c.id)}>{c.name}</button>)}
        </div>
        <h3>{car.name}</h3>
        <p>{car.blurb}</p>
        <dl className="spec"><div><dt>Passengers</dt><dd>{car.seats}</dd></div><div><dt>Large bags</dt><dd>{car.bags}</dd></div><div><dt>Fare</dt><dd>×{car.factor}</dd></div></dl>
        <div className="seg" role="group" aria-label="View">
          <button type="button" aria-pressed={!inside} onClick={() => setInside(false)}>Outside</button>
          <button type="button" aria-pressed={inside} onClick={() => setInside(true)}>Inside</button>
        </div>
        <p className="muted">Illustrative images of an unbranded car.</p>
      </div>
    </div>
  );
}

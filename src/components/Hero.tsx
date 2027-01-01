"use client";
/* eslint-disable @next/next/no-img-element */
// "Night Arrival": a car comes down a rain-soaked street, stops, and the booking form is beside it.
// The street and car are images made with ChatGPT; the movement and rain are done here.
import Link from "next/link";
import { useEffect, useRef } from "react";
import QuickBook from "./QuickBook";
import Rain from "./Rain";

// Starts the drive as soon as the car picture is ready, without waiting for the page's scripts to load.
const START = `(function(){var i=document.getElementById("night-car");function go(){i.closest(".night-lane").setAttribute("data-go","")}function when(){i.decode().then(go,go)}i.complete?when():i.onload=when})()`;
const PHONE = "(max-width: 820px)";

export default function Hero() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current!;
    // The script above does not run when this page is reached from another page of the site.
    const car = el.querySelector<HTMLImageElement>("#night-car")!;
    const go = () => car.closest(".night-lane")!.setAttribute("data-go", "");
    car.decode().then(go, go);
    // Scrolling away moves the camera closer. Not on phones, where it makes scrolling stutter.
    if (matchMedia(PHONE).matches) return;
    const scroll = () => el.style.setProperty("--s", String(Math.min(1, scrollY / el.offsetHeight)));
    addEventListener("scroll", scroll, { passive: true });
    return () => removeEventListener("scroll", scroll);
  }, []);

  const look = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") root.current!.style.setProperty("--px", String(e.clientX / innerWidth - 0.5));
  };

  return (
    <section ref={root} className="night" onPointerMove={look}>
      <div className="night-scene" aria-hidden="true">
        <div className="night-world">
          <picture>
            <source media={PHONE} srcSet="/img/hero/street-tall-sm.webp" />
            <img className="night-street" src="/img/hero/street.webp" alt="" fetchPriority="high" />
          </picture>
          <div className="night-lane" suppressHydrationWarning>
            <div className="night-car">
              {/* Lazy, so phones, which hide the reflection, never fetch it. */}
              <img className="mirror" src="/img/hero/car.webp" alt="" loading="lazy" />
              <picture>
                <source media={PHONE} srcSet="/img/hero/car-sm.webp" />
                <img id="night-car" className="car" src="/img/hero/car.webp" alt="" fetchPriority="high" />
              </picture>
              <span className="beam left" />
              <span className="beam right" />
            </div>
            <script dangerouslySetInnerHTML={{ __html: START }} />
          </div>
        </div>
        <Rain />
      </div>
      <div className="night-copy">
        <div className="night-head">
          <p className="eyebrow">Private hire · Manchester</p>
          <h1>Your car,<br />already on its way.</h1>
          <p className="lead">See your fare before you book, then watch your driver arrive.</p>
        </div>
        <QuickBook />
        <p className="night-desk">Run a taxi firm? <Link href="/dispatch">Open the dispatch desk</Link></p>
      </div>
    </section>
  );
}

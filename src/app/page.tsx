import Link from "next/link";
import Fleet from "../components/Fleet";
import Hero from "../components/Hero";
import Reveal from "../components/Reveal";
import Tilt from "../components/Tilt";
import WhereTo from "../components/WhereTo";

const SERVICES = [
  ["airport", "Airport transfers", "A fixed fare to Manchester Airport, with room for your bags."],
  ["business", "Business travel", "Quiet cars, on time, ready for the next meeting."],
  ["driver", "Meet and greet", "Your driver at the station door, ready when you are."],
  ["night", "Late nights", "Around the clock, with the night rate shown before you book."],
];
const STEPS = [
  ["Choose your trip", "Pick two places. The route and fare appear straight away."],
  ["A driver is assigned", "The desk sends the nearest suitable car, or does it automatically."],
  ["Follow it live", "Watch the car approach on the 3D map and cancel any time before you board."],
];
const FAQ = [
  ["Is the fare fixed?", "Yes. It is calculated from the route, the car and the time, and shown before you book."],
  ["Can I book ahead?", "Up to seven days ahead. A driver is assigned from 30 minutes before pickup."],
  ["Can I cancel?", "Any time until you are in the car."],
  ["Is this a real company?", "No. It is a demo showing what LYD Orbit can build for a private hire firm."],
];

export default function Home() {
  return (
    <>
      <Hero />
      <section className="wrap reveal" id="where">
        <p className="eyebrow">From Piccadilly Station</p>
        <h2>Where to?</h2>
        <WhereTo />
      </section>
      <section className="wrap reveal">
        <p className="eyebrow">The fleet</p>
        <h2>Pick your car. Step inside.</h2>
        <Fleet />
      </section>
      <section className="wrap reveal">
        <p className="eyebrow">Services</p>
        <h2>Wherever the day takes you.</h2>
        <div className="cards">
          {SERVICES.map(([img, title, text]) => (
            <Tilt key={img} className="photo"><img src={`/img/${img}.webp`} alt="" loading="lazy" width="1200" height="800" /><div><h3>{title}</h3><p>{text}</p></div></Tilt>
          ))}
        </div>
      </section>
      <section className="wrap reveal">
        <p className="eyebrow">How it works</p>
        <h2>Three steps, no phone queue.</h2>
        <ol className="steps">{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>
      <section className="wrap reveal narrow">
        <h2>Questions</h2>
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        <p className="actions"><Link className="btn" href="/book">Book a ride</Link></p>
      </section>
      <Reveal />
    </>
  );
}

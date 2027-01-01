"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Home"], ["/book", "Book"], ["/track", "My ride"], ["/dispatch", "Dispatch"]];

export function Header() {
  const path = usePathname().replace(/\/$/, "") || "/";
  return (
    <header className="top">
      <Link href="/" className="logo"><span aria-hidden="true">◗</span> Nightjar <b>Cars</b></Link>
      <nav aria-label="Main">{LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{name}</Link>)}</nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <p><b>Demo concept by LYD Orbit.</b> Nightjar Cars, its drivers and its trips are invented. The Manchester map is real, but the firm does not operate there and has no link with any place named. No car will come, nothing is charged and no messages are sent. Please do not enter real personal details.</p>
      <p>Not included in this demo: real GPS, payments, SMS or email, and staff logins.</p>
    </footer>
  );
}

import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import { Footer, Header } from "../components/Chrome";
import "./globals.css";

const body = Manrope({ subsets: ["latin"], variable: "--body" });
const head = Sora({ subsets: ["latin"], variable: "--head" });

export const metadata: Metadata = { title: { default: "Nightjar Cars · Private hire in Manchester (demo)", template: "%s · Nightjar Cars (demo)" }, description: "A demo private hire website with live tracking and a dispatch desk, by LYD Orbit.", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#070b14" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${body.variable} ${head.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}

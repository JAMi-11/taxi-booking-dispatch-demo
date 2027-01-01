import { Suspense } from "react";
import ClientOnly from "../../components/ClientOnly";
import Track from "../../components/Track";

export const metadata = { title: "My ride" };
export default function Page() {
  return <div className="wrap page"><ClientOnly><Suspense><Track /></Suspense></ClientOnly></div>;
}

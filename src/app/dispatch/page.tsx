import ClientOnly from "../../components/ClientOnly";
import Dispatch from "../../components/Dispatch";

export const metadata = { title: "Dispatch desk" };
export default function Page() {
  return <div className="wrap wide page"><ClientOnly><Dispatch /></ClientOnly></div>;
}

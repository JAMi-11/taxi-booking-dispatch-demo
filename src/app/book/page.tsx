import Book from "../../components/Book";
import ClientOnly from "../../components/ClientOnly";

export const metadata = { title: "Book a ride" };
export default function Page() {
  return <div className="wrap page"><ClientOnly><Book /></ClientOnly></div>;
}

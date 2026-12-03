import type { Metadata } from "next";
import { BookingView } from "../../components/booking-view.tsx";

export const metadata: Metadata = { title: "Your booking — Mend" };

export default function BookingPage() {
  return <BookingView />;
}

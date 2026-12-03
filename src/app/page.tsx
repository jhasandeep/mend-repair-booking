import { BookingFlow } from "../components/booking-flow.tsx";
import { HeroArt } from "../components/hero-art.tsx";
import { CheckIcon } from "../components/icons.tsx";

const PROMISES = ["Pay at the shop", "Free cancellation", "No account needed"];

export default function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <p className="eyebrow">Phone &amp; laptop diagnosis</p>
          <h1>
            Get it looked at. <em>Know exactly when.</em>
          </h1>
          <p className="lede">
            A 30-minute diagnosis with our technician. See the open times first; we ask who you are
            only at the end.
          </p>
          <ul className="promises">
            {PROMISES.map((promise) => (
              <li key={promise}>
                <span>
                  <CheckIcon size={12} />
                </span>
                {promise}
              </li>
            ))}
          </ul>
        </div>
        <HeroArt />
      </div>
      <noscript>
        <p className="panel panel-alert">Booking needs JavaScript. Please enable it and reload.</p>
      </noscript>
      <BookingFlow />
    </>
  );
}

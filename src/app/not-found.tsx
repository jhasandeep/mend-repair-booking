import Link from "next/link";

export default function NotFound() {
  return (
    <div className="narrow">
      <h1>There’s nothing at this address</h1>
      <p className="lede">
        To see a booking, open the full private link. To make one, start here.
      </p>
      <Link className="button button-primary" href="/">
        See open times
      </Link>
    </div>
  );
}

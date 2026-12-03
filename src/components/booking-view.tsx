"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelBooking, fetchBooking } from "../lib/api.ts";
import { takeJustBooked } from "../lib/attempt.ts";
import { calendarFile } from "../lib/calendar.ts";
import { longDay, price, time, when } from "../lib/format.ts";
import type { Booking } from "../lib/types.ts";
import { AlertIcon, CalendarIcon, CheckIcon, CopyIcon, CrossIcon } from "./icons.tsx";
import { SummaryCard } from "./summary-card.tsx";

type View =
  | { state: "loading" }
  | { state: "not_found" }
  | { state: "error" }
  | { state: "ready"; booking: Booking; token: string };

export function BookingView() {
  const [view, setView] = useState<View>({ state: "loading" });
  /** Reference of the booking made a moment ago, if that is how we got here. */
  const [justBooked, setJustBooked] = useState<string | null>(null);

  const load = useCallback(async () => {
    const token = location.hash.slice(1);
    if (!token) return setView({ state: "not_found" });
    const result = await fetchBooking(token);
    if (result.ok) {
      const { booking } = result.data;
      if (takeJustBooked(booking.reference)) setJustBooked(booking.reference);
      setView({ state: "ready", booking, token });
    } else if (result.error === "not_found") {
      setView({ state: "not_found" });
    } else {
      // Keep showing a booking we already have if only a background refresh failed.
      setView((current) => (current.state === "ready" ? current : { state: "error" }));
    }
  }, []);

  useEffect(() => {
    void load();
    const changed = () => {
      setView({ state: "loading" });
      void load();
    };
    const refresh = () => document.visibilityState === "visible" && void load();
    window.addEventListener("hashchange", changed);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("hashchange", changed);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  if (view.state === "loading") {
    return (
      <div className="narrow skeleton" role="status">
        <span className="sr-only">Opening your booking…</span>
        <div className="bone bone-title" />
        <div className="bone bone-ticket" />
      </div>
    );
  }

  if (view.state === "not_found") {
    return (
      <div className="narrow">
        <h1>This link doesn’t open a booking</h1>
        <p className="lede">
          Part of it may be missing. Copy the whole private link, including everything after the “#”,
          and open it again.
        </p>
        <Link className="button button-primary" href="/">
          Book a new appointment
        </Link>
      </div>
    );
  }

  if (view.state === "error") {
    return (
      <div className="narrow">
        <div className="panel panel-alert" role="alert">
          <h1 className="h-small">We couldn’t open your booking just now</h1>
          <p>Your booking is unchanged. Check your connection and try again.</p>
          <button
            className="button"
            onClick={() => {
              setView({ state: "loading" });
              void load();
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <BookingDetails
      booking={view.booking}
      token={view.token}
      justBooked={justBooked === view.booking.reference}
      onChange={(booking) => setView({ ...view, booking })}
      onStale={load}
    />
  );
}

type DetailsProps = {
  booking: Booking;
  token: string;
  justBooked: boolean;
  onChange: (booking: Booking) => void;
  onStale: () => Promise<void>;
};

function BookingDetails({ booking, token, justBooked, onChange, onStale }: DetailsProps) {
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<"yes" | "manual" | null>(null);
  const [link, setLink] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  const linkInput = useRef<HTMLInputElement>(null);

  const cancelled = booking.status === "cancelled";
  const past = !cancelled && !booking.canCancel;

  useEffect(() => setLink(location.href), [token]);
  useEffect(() => {
    if (asking) keepButton.current?.focus();
    else if (wasAsking.current) cancelButton.current?.focus(); // return focus where it came from
    wasAsking.current = asking;
  }, [asking]);
  useEffect(() => {
    heading.current?.focus();
  }, [booking.status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      linkInput.current?.select(); // clipboard needs HTTPS; leave it selected for the customer
      setCopied("manual");
    }
  }

  function addToCalendar() {
    const url = URL.createObjectURL(
      new Blob([calendarFile(booking, link)], { type: "text/calendar" }),
    );
    const anchor = Object.assign(document.createElement("a"), {
      href: url,
      download: `mend-${booking.reference}.ics`,
    });
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function cancel() {
    setCancelling(true);
    setFailed(false);
    const result = await cancelBooking(token);
    setCancelling(false);
    if (result.ok) {
      setAsking(false);
      onChange(result.data.booking);
    } else if (result.error === "too_late_to_cancel") {
      setAsking(false);
      await onStale();
    } else {
      setFailed(true);
    }
  }

  const status = cancelled ? "cancelled" : past ? "past" : "confirmed";
  const title = cancelled
    ? "Booking cancelled"
    : past
      ? "This appointment time has passed"
      : justBooked
        ? "You’re booked."
        : "Your booking is confirmed";

  return (
    <div className="booking">
      <header className="booking-head">
        {/* Keyed so the pop replays when the status changes. */}
        <span key={status} className={`result-icon result-${status}`}>
          {cancelled ? <CrossIcon /> : past ? <CalendarIcon /> : <CheckIcon size={38} />}
        </span>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className="lede" role="status">
          {cancelled
            ? `No fee. ${when(booking.startsAt)} is open again for other customers.`
            : past
              ? "It can no longer be cancelled. You can book a new time below."
              : `See you ${longDay(booking.startsAt)} at ${time(booking.startsAt)}. There’s nothing else to confirm.`}
        </p>
      </header>

      <SummaryCard
        title="Booking summary"
        reference={booking.reference}
        serviceName={booking.serviceName}
        pricePaise={booking.pricePaise}
        startsAt={booking.startsAt}
        endsAt={booking.endsAt}
        name={booking.name}
        email={booking.email}
        status={status}
      />

      <div className="booking-side">
        {cancelled || past ? (
          <>
            {cancelled && (
              <p>If you saved it to your calendar, remove that entry too — we can’t do it for you.</p>
            )}
            <Link className="button button-primary" href="/">
              Book a new time
            </Link>
          </>
        ) : (
          <>
            <section className="panel" aria-labelledby="h-keep">
              <h2 id="h-keep">Keep this private link</h2>
              <p>
                It’s your only way back, because we don’t send email. Anyone who has it can see and
                cancel this booking.
              </p>
              <label className="sr-only" htmlFor="private-link">
                Private booking link
              </label>
              <input
                id="private-link"
                ref={linkInput}
                className="link-input"
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <div className="actions">
                <button type="button" className="button" onClick={copy}>
                  {copied === "yes" ? <CheckIcon /> : <CopyIcon />}
                  {copied === "yes" ? "Link copied" : "Copy link"}
                </button>
                <button type="button" className="button button-quiet" onClick={addToCalendar}>
                  <CalendarIcon /> Add to calendar
                </button>
              </div>
              <p className="hint" aria-live="polite">
                {copied === "manual"
                  ? "Copying is blocked here. The link is selected: copy it from the menu."
                  : "The calendar entry includes this link and a reminder 2 hours before."}
              </p>
            </section>

            <section className="card" aria-labelledby="h-next">
              <h2 id="h-next">What to do next</h2>
              <ol className="next-steps">
                <li>Back up anything important on your device if you can.</li>
                <li>Bring the device and its charger at {time(booking.startsAt)}.</li>
                <li>
                  Pay the {price(booking.pricePaise)} diagnostic fee at the shop. Any repair is quoted
                  separately.
                </li>
              </ol>
            </section>

            <section className="cancel" aria-labelledby="h-cancel">
              <h2 id="h-cancel">Can’t make it?</h2>
              {!asking ? (
                <>
                  <p>Cancel free of charge so someone else can have the time.</p>
                  <button
                    type="button"
                    ref={cancelButton}
                    className="button button-danger"
                    onClick={() => setAsking(true)}
                  >
                    Cancel booking
                  </button>
                </>
              ) : (
                <div
                  className="panel panel-confirm"
                  role="group"
                  aria-labelledby="cancel-question"
                  onKeyDown={(e) => e.key === "Escape" && setAsking(false)}
                >
                  <p id="cancel-question">
                    <strong>Cancel {when(booking.startsAt)}?</strong> No fee. The time is released
                    immediately and may be taken by someone else.
                  </p>
                  {failed && (
                    <p className="field-error" role="alert">
                      <AlertIcon /> We couldn’t confirm the cancellation. Trying again is safe.
                    </p>
                  )}
                  <div className="actions">
                    <button
                      type="button"
                      ref={keepButton}
                      className="button button-quiet"
                      onClick={() => setAsking(false)}
                    >
                      Keep booking
                    </button>
                    <button
                      type="button"
                      className="button button-danger-solid"
                      aria-disabled={cancelling}
                      onClick={() => !cancelling && void cancel()}
                    >
                      {cancelling ? "Cancelling…" : failed ? "Try again" : "Yes, cancel it"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

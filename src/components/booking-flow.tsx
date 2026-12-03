"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAvailability, sendBooking } from "../lib/api.ts";
import {
  attemptFor,
  loadAttempt,
  markJustBooked,
  saveAttempt,
  type Attempt,
} from "../lib/attempt.ts";
import { price, time, when } from "../lib/format.ts";
import type { Availability, BookingRequest, FieldErrors, Slot } from "../lib/types.ts";
import { EMAIL_MAX, NAME_MAX, emailError, nameError } from "../lib/validate.ts";
import { AlertIcon, ArrowIcon, CheckIcon } from "./icons.tsx";
import { ServicePicker } from "./service-picker.tsx";
import { SlotPicker } from "./slot-picker.tsx";
import { SummaryCard } from "./summary-card.tsx";

/** "unknown": no definite reply, so the booking may exist. "rejected": it does not. */
type Problem = "unknown" | "rejected" | null;

/** The open times closest to the one the customer wanted. */
function nearest(slots: Slot[], wanted: string): Slot[] {
  const target = Date.parse(wanted);
  return slots
    .filter((slot) => slot.available)
    .sort(
      (a, b) =>
        Math.abs(Date.parse(a.startsAt) - target) - Math.abs(Date.parse(b.startsAt) - target),
    )
    .slice(0, 2);
}

export function BookingFlow() {
  const [data, setData] = useState<Availability | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<BookingRequest>({
    serviceId: "",
    slotId: "",
    name: "",
    email: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [detailsOpened, setDetailsOpened] = useState(false);
  /** Start time of a slot that was chosen but is no longer open. */
  const [lostSlot, setLostSlot] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [sending, setSending] = useState(false);
  const [unfinished, setUnfinished] = useState<Attempt | null>(null);
  const [detailsInView, setDetailsInView] = useState(false);

  // Refs mirror what async callbacks need to read at the moment they run.
  const attempt = useRef<Attempt | null>(null);
  const unresolved = useRef(false);
  const inFlight = useRef(false);
  const focusNotice = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const formRef = useRef(form);
  const dataRef = useRef(data);
  const detailsRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const unfinishedRef = useRef<HTMLDivElement>(null);
  formRef.current = form;
  dataRef.current = data;

  /** Takes in fresh availability and says so if the chosen time has gone. */
  const apply = useCallback((next: Availability) => {
    const chosen = formRef.current.slotId;
    const stillOpen = next.slots.some((slot) => slot.id === chosen && slot.available);
    // After a lost reply the "taken" slot may be the customer's own, so keep it selected.
    if (chosen && !stillOpen && !unresolved.current) {
      const previous = dataRef.current?.slots.find((slot) => slot.id === chosen);
      setLostSlot(previous?.startsAt ?? next.serverNow);
      setForm((current) => ({ ...current, slotId: "" }));
      setDetailsOpened(true);
    }
    setData(next);
  }, []);

  const load = useCallback(async () => {
    const result = await fetchAvailability();
    if (inFlight.current) return;
    if (result.ok) {
      apply(result.data);
      setLoadFailed(false);
    } else if (!dataRef.current) {
      setLoadFailed(true);
    }
  }, [apply]);

  useEffect(() => {
    const saved = loadAttempt();
    if (saved) {
      history.scrollRestoration = "manual"; // the banner must not load off-screen
      attempt.current = saved;
      setUnfinished(saved);
      setForm((current) => ({ ...current, name: saved.request.name, email: saved.request.email }));
    }
    void load();

    // Keep times honest if the page has been sitting open.
    const refresh = () => document.visibilityState === "visible" && void load();
    const timer = setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    // Coming back with the Back button can restore a frozen "Booking…" screen.
    const restored = (event: PageTransitionEvent) => event.persisted && location.reload();
    window.addEventListener("pageshow", restored);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", restored);
    };
  }, [load]);

  const hasData = data !== null;
  const foundUnfinished = hasData && unfinished !== null;
  useEffect(() => {
    if (!foundUnfinished) return;
    // Focusing also scrolls it into view; wait a frame so layout has settled.
    const frame = requestAnimationFrame(() => unfinishedRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [foundUnfinished]);
  useEffect(() => {
    const section = detailsRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setDetailsInView(entry.isIntersecting), {
      rootMargin: "0px 0px -25% 0px",
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [hasData]);

  useEffect(() => {
    if (form.serviceId && form.slotId) setDetailsOpened(true);
  }, [form.serviceId, form.slotId]);

  // Focus moves to a notice only when it answers the customer's own submission.
  useEffect(() => {
    if (!focusNotice.current || !noticeRef.current) return;
    focusNotice.current = false;
    noticeRef.current.focus();
  });

  function update(field: keyof BookingRequest, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === "slotId") setLostSlot(null);
    setProblem((current) => (current === "rejected" ? null : current));
    // Once a field has complained, re-check as the customer fixes it.
    setErrors((current) => {
      if (!current[field]) return current;
      const check = field === "name" ? nameError : field === "email" ? emailError : null;
      return { ...current, [field]: check?.(value) ?? undefined };
    });
  }

  function checkOnBlur(field: "name" | "email") {
    const value = form[field];
    if (!value.trim()) return;
    const check = field === "name" ? nameError : emailError;
    setErrors((current) => ({ ...current, [field]: check(value) ?? undefined }));
  }

  function focusField(found: FieldErrors) {
    const selector = found.serviceId
      ? 'input[name="service"]'
      : found.slotId
        ? 'input[name="slot"]:not(:disabled)'
        : found.name
          ? "#name"
          : "#email";
    document.querySelector<HTMLElement>(selector)?.focus();
  }

  /** After a click or tap, brings the first unfinished step to the top of the screen. */
  function advance(picked: "serviceId" | "slotId") {
    const other = picked === "serviceId" ? form.slotId : form.serviceId;
    const target = other ? "step-details" : picked === "serviceId" ? "step-time" : "step-service";
    clearTimeout(advanceTimer.current);
    // A short pause lets the customer see their choice register before the page moves.
    // Smooth or instant follows the CSS, which respects reduced motion.
    advanceTimer.current = setTimeout(
      () => document.getElementById(target)?.scrollIntoView(),
      250,
    );
  }

  async function send(next: Attempt) {
    if (inFlight.current) return; // swallows double clicks before React re-renders
    inFlight.current = true;
    unresolved.current = true;
    attempt.current = next;
    saveAttempt(next);
    setSending(true);
    setProblem(null);
    setLostSlot(null);

    const result = await sendBooking(next.request, next.key);

    if (result.ok) {
      saveAttempt(null);
      markJustBooked(result.data.booking.reference);
      // The token sits after "#", so the browser never sends it to the server in a URL.
      location.assign(`/booking#${result.data.token}`);
      return; // stay in the "sending" state while the next page loads
    }

    inFlight.current = false;
    setSending(false);
    focusNotice.current = true;

    if (result.error === "network" || result.error === "server_error") {
      setProblem("unknown");
      return;
    }

    // Any other reply is definite: nothing was booked.
    unresolved.current = false;
    saveAttempt(null);
    setUnfinished(null);

    if (result.availability) {
      const wanted = dataRef.current?.slots.find((slot) => slot.id === next.request.slotId);
      setData(result.availability);
      setForm((current) => ({ ...current, ...next.request, slotId: "" }));
      setDetailsOpened(true);
      setLostSlot(wanted?.startsAt ?? result.availability.serverNow);
    } else if (result.fields) {
      focusNotice.current = false;
      setErrors(result.fields);
      focusField(result.fields);
    } else {
      attempt.current = null;
      setProblem("rejected");
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: FieldErrors = {};
    if (!form.serviceId) found.serviceId = "Choose a service.";
    if (!form.slotId) found.slotId = "Choose an appointment time.";
    const name = nameError(form.name);
    if (name) found.name = name;
    const email = emailError(form.email);
    if (email) found.email = email;
    setErrors(found);
    if (Object.keys(found).length > 0) return focusField(found);

    void send(attemptFor(form, attempt.current));
  }

  function takeInstead(slot: Slot) {
    update("slotId", slot.id);
    setTimeout(() => document.getElementById(form.name ? "confirm" : "name")?.focus());
  }

  if (!data) {
    return loadFailed ? (
      <div className="panel panel-alert load-error" role="alert">
        <h2>We couldn’t load the appointment times</h2>
        <p>Nothing was booked. Check your connection and try again.</p>
        <button
          className="button"
          onClick={() => {
            setLoadFailed(false);
            void load();
          }}
        >
          Try again
        </button>
      </div>
    ) : (
      <div className="skeleton" role="status">
        <p className="loading-label">Loading services and appointment times…</p>
        <div className="bone bone-title" />
        <div className="bone-row">
          <div className="bone bone-card" />
          <div className="bone bone-card" />
        </div>
        <div className="bone bone-title" />
        <div className="bone bone-line" />
        <div className="bone bone-line" />
      </div>
    );
  }

  const service = data.services.find((s) => s.id === form.serviceId);
  const slot = data.slots.find((s) => s.id === form.slotId);
  const showDetails = detailsOpened || Boolean(service && slot);
  const alternatives = lostSlot ? nearest(data.slots, lostSlot) : [];
  const nextStep = !service
    ? { target: "step-service", label: "Service" }
    : !slot
      ? { target: "step-time", label: "Pick a time" }
      : { target: "step-details", label: "Details" };

  return (
    <div className="layout">
      <form className="steps" onSubmit={submit} noValidate>
        {unfinished && !problem && (
          <div className="panel panel-note" ref={unfinishedRef} tabIndex={-1}>
            <h2>Your last request didn’t get a reply</h2>
            <p>
              We can check it now using the same details ({unfinished.request.email}). If it already
              went through you’ll see that booking; it can’t create a second one.
            </p>
            <div className="actions">
              <button
                type="button"
                className="button"
                disabled={sending}
                onClick={() => void send(unfinished)}
              >
                {sending ? "Checking…" : "Check and finish booking"}
              </button>
              <button
                type="button"
                className="button button-quiet"
                onClick={() => {
                  saveAttempt(null);
                  attempt.current = null;
                  setUnfinished(null);
                }}
              >
                Start over
              </button>
            </div>
          </div>
        )}

        <section className="step" id="step-service" aria-labelledby="h-service">
          <h2 id="h-service">
            <span className={`step-number${service ? " done" : ""}`}>
              {service ? <CheckIcon /> : 1}
            </span>
            What needs a look?
          </h2>
          <ServicePicker
            services={data.services}
            value={form.serviceId}
            error={errors.serviceId}
            onChange={(id) => update("serviceId", id)}
            onPick={() => advance("serviceId")}
          />
        </section>

        <section className="step" id="step-time" aria-labelledby="h-time">
          <h2 id="h-time">
            <span className={`step-number${slot ? " done" : ""}`}>{slot ? <CheckIcon /> : 2}</span>
            When can you come in?
          </h2>
          <SlotPicker
            slots={data.slots}
            serverNow={data.serverNow}
            value={form.slotId}
            error={errors.slotId}
            onChange={(id) => update("slotId", id)}
            onPick={() => advance("slotId")}
            onRefresh={() => void load()}
          />
        </section>

        <section className="step" id="step-details" ref={detailsRef} aria-labelledby="h-details">
          <h2 id="h-details">
            <span className="step-number">3</span>
            Who should we expect?
          </h2>

          {!showDetails ? (
            <p className="locked">
              Pick a service and a time first. After that we only need your name and email.
            </p>
          ) : (
            <>
              {lostSlot && (
                <div className="panel panel-alert" role="alert" tabIndex={-1} ref={noticeRef}>
                  <h3>
                    <AlertIcon />
                    {Date.parse(lostSlot) <= Date.parse(data.serverNow)
                      ? "That appointment time has just passed"
                      : `Someone else just took ${when(lostSlot)}`}
                  </h3>
                  {alternatives.length > 0 ? (
                    <>
                      <p>
                        You haven’t been booked. Your details are still here: choose the closest open
                        time and confirm.
                      </p>
                      <div className="actions">
                        {alternatives.map((alternative) => (
                          <button
                            type="button"
                            key={alternative.id}
                            className="button button-quiet"
                            onClick={() => takeInstead(alternative)}
                          >
                            Use {when(alternative.startsAt)}
                          </button>
                        ))}
                        <a className="text-link" href="#step-time">
                          See all times
                        </a>
                      </div>
                    </>
                  ) : (
                    <p>You haven’t been booked, and no other times are open right now.</p>
                  )}
                </div>
              )}

              <div className="field">
                <label htmlFor="name">Your name</label>
                <input
                  id="name"
                  name="name"
                  autoComplete="name"
                  maxLength={NAME_MAX}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  onBlur={() => checkOnBlur("name")}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "name-error" : undefined}
                />
                {/* Space is reserved, so an error on blur never moves the next tap target. */}
                <div className="field-message">
                  {errors.name && (
                    <p id="name-error" className="field-error">
                      {errors.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="field">
                <label htmlFor="email">Email</label>
                <p id="email-hint" className="hint">
                  Kept with your booking so the shop can match you to it. We won’t email you.
                </p>
                <input
                  id="email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={EMAIL_MAX}
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  onBlur={() => checkOnBlur("email")}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-hint email-error" : "email-hint"}
                />
                <div className="field-message">
                  {errors.email && (
                    <p id="email-error" className="field-error">
                      {errors.email}
                    </p>
                  )}
                </div>
              </div>

              {problem && (
                <div className="panel panel-alert" role="alert" tabIndex={-1} ref={noticeRef}>
                  <h3>
                    <AlertIcon />
                    {problem === "unknown"
                      ? "We didn’t hear back, so we can’t confirm yet"
                      : "That didn’t go through"}
                  </h3>
                  <p>
                    {problem === "unknown"
                      ? "Press “Try again” without changing anything. If the first attempt did reach us, you’ll see that same booking — never a second one."
                      : "Nothing was booked. Check your choices and confirm again."}
                  </p>
                </div>
              )}

              <p className="review" aria-live="polite">
                {service && slot ? (
                  <>
                    <strong>
                      {service.name}, {when(slot.startsAt)}
                    </strong>
                    <br />
                    {price(service.pricePaise)} diagnostic fee, paid at the shop. Nothing to pay
                    online.
                    <br />
                    After you confirm, you get a private link to view or cancel the booking.
                    Cancelling is free until it starts.
                  </>
                ) : (
                  "Choose a time above to continue."
                )}
              </p>

              <button id="confirm" className="button button-primary" aria-disabled={sending}>
                {sending ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> Booking your time…
                  </>
                ) : problem === "unknown" ? (
                  "Try again"
                ) : slot ? (
                  `Confirm ${time(slot.startsAt)} booking`
                ) : (
                  "Confirm booking"
                )}
              </button>
            </>
          )}
        </section>
      </form>

      <aside className="aside" aria-label="Your selection">
        <SummaryCard
          title="Your booking"
          serviceName={service?.name}
          pricePaise={service?.pricePaise}
          startsAt={slot?.startsAt}
          endsAt={slot?.endsAt}
        />
        {service && slot && !detailsInView && (
          <button
            type="button"
            className="button aside-next"
            onClick={() => {
              document.getElementById("step-details")?.scrollIntoView();
              document.getElementById("name")?.focus({ preventScroll: true });
            }}
          >
            Add your name and email <ArrowIcon />
          </button>
        )}
        <p className="aside-note">Not booked until you press Confirm.</p>
      </aside>

      {(service || slot) && !detailsInView && (
        <div className="dock">
          <p>
            <strong>
              {service ? `${service.name} · ${price(service.pricePaise)}` : "No service yet"}
            </strong>
            <span>{slot ? when(slot.startsAt) : "No time yet"} · not booked</span>
          </p>
          <button
            type="button"
            className="button"
            onClick={() => document.getElementById(nextStep.target)?.scrollIntoView()}
          >
            {nextStep.label} <ArrowIcon />
          </button>
        </div>
      )}
    </div>
  );
}

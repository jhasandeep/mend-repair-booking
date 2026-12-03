import { dayKey, longDay, relativeDay, shortDay, time } from "../lib/format.ts";
import type { Slot } from "../lib/types.ts";

type Props = {
  slots: Slot[];
  serverNow: string;
  value: string;
  error?: string;
  onChange: (id: string) => void;
  /** Chosen with a mouse or finger. Arrow keys only browse, so they don't count. */
  onPick: () => void;
  onRefresh: () => void;
};

export function SlotPicker(props: Props) {
  const { slots, serverNow, value, error, onChange, onPick, onRefresh } = props;
  const open = slots.filter((slot) => slot.available);

  if (open.length === 0) {
    return (
      <div className="panel empty">
        <h3>Every appointment is taken right now</h3>
        <p>
          Nothing has been asked of you and nothing was booked. Times reappear when someone cancels.
        </p>
        <button type="button" className="button button-quiet" onClick={onRefresh}>
          Check again
        </button>
      </div>
    );
  }

  const days = new Map<string, Slot[]>();
  for (const slot of slots) {
    const key = dayKey(slot.startsAt);
    days.set(key, [...(days.get(key) ?? []), slot]);
  }

  return (
    <fieldset aria-describedby={error ? "slot-note slot-error" : "slot-note"}>
      <legend className="sr-only">Appointment time</legend>
      <p id="slot-note" className="note note-top">
        {open.length} of {slots.length} times open · India time (IST) · 30 minutes each
      </p>
      <div className="days">
        {[...days.values()].map((daySlots) => {
          const first = daySlots[0].startsAt;
          return (
            <div className="day" key={first} role="group" aria-label={longDay(first)}>
              <p className="day-label">
                <strong>{relativeDay(first, serverNow)}</strong>
                <span>{shortDay(first).replace(/^\S+ /, "")}</span>
              </p>
              <div className="times">
                {daySlots.map((slot) => (
                  <label key={slot.id} className="choice slot">
                    <input
                      type="radio"
                      name="slot"
                      value={slot.id}
                      checked={value === slot.id}
                      disabled={!slot.available}
                      onChange={() => onChange(slot.id)}
                      onClick={(event) => event.detail > 0 && onPick()}
                      aria-label={`${longDay(first)}, ${time(slot.startsAt)}${slot.available ? "" : ", taken"}`}
                      aria-invalid={Boolean(error)}
                    />
                    <span className="slot-time">{time(slot.startsAt)}</span>
                    {!slot.available && <span className="slot-taken">Taken</span>}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="note">That’s every appointment on the calendar right now.</p>
      {error && (
        <p id="slot-error" className="field-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

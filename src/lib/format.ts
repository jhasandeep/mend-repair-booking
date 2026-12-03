/** Everything is shown in the shop's timezone, whatever the customer's device is set to. */
export const SHOP_TIME_ZONE = "Asia/Kolkata";

const parts = (iso: string, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: SHOP_TIME_ZONE, ...options })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );

export const price = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

export function time(iso: string): string {
  const p = parts(iso, { hour: "numeric", minute: "2-digit", hour12: true });
  return `${p.hour}:${p.minute} ${p.dayPeriod.toLowerCase()}`;
}

export function shortDay(iso: string): string {
  const p = parts(iso, { weekday: "short", day: "numeric", month: "short" });
  return `${p.weekday} ${p.day} ${p.month.slice(0, 3)}`;
}

export function longDay(iso: string): string {
  const p = parts(iso, { weekday: "long", day: "numeric", month: "long" });
  return `${p.weekday} ${p.day} ${p.month}`;
}

export function dayKey(iso: string): string {
  const p = parts(iso, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${p.year}-${p.month}-${p.day}`;
}

/** "Today", "Tomorrow" or the weekday, judged by the server's clock. */
export function relativeDay(iso: string, nowIso: string): string {
  const days = (Date.parse(dayKey(iso)) - Date.parse(dayKey(nowIso))) / 86_400_000;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return parts(iso, { weekday: "long" }).weekday;
}

export const when = (iso: string) => `${shortDay(iso)}, ${time(iso)}`;

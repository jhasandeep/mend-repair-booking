import type { Booking } from "./types.ts";

const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escape = (text: string) => text.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");

/**
 * Builds a calendar entry in the browser; nothing is sent anywhere. The private link
 * goes in the description, because with no email it is easy to lose.
 */
export function calendarFile(booking: Booking, link: string): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mend//Repair booking//EN",
    "BEGIN:VEVENT",
    `UID:${booking.reference}@mend.example`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(booking.startsAt)}`,
    `DTEND:${stamp(booking.endsAt)}`,
    `SUMMARY:${escape(`${booking.serviceName} at Mend (${booking.reference})`)}`,
    `DESCRIPTION:${escape(`Bring your device and charger.\nView or cancel (private link): ${link}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Repair appointment in 2 hours",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

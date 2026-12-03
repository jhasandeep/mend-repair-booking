/** Shapes shared by the API and the browser. Money is in paise, times are ISO-8601 UTC. */

export type Service = {
  id: string;
  name: string;
  pricePaise: number;
  durationMinutes: number;
};

export type Slot = {
  id: string;
  startsAt: string;
  endsAt: string;
  available: boolean;
};

export type Availability = {
  serverNow: string;
  services: Service[];
  slots: Slot[];
};

export type Booking = {
  reference: string;
  status: "confirmed" | "cancelled";
  serviceName: string;
  pricePaise: number;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  name: string;
  email: string;
  cancelledAt: string | null;
  canCancel: boolean;
};

export type BookingRequest = {
  serviceId: string;
  slotId: string;
  name: string;
  email: string;
};

export type FieldErrors = Partial<Record<keyof BookingRequest, string>>;

export type ErrorCode =
  | "invalid_request"
  | "slot_taken"
  | "slot_unavailable"
  | "idempotency_key_reused"
  | "not_found"
  | "too_late_to_cancel"
  | "server_error";

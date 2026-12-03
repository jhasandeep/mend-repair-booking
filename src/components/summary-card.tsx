import { longDay, price, time } from "../lib/format.ts";
import { CalendarIcon } from "./icons.tsx";

type Props = {
  title: string;
  serviceName?: string;
  pricePaise?: number;
  startsAt?: string;
  endsAt?: string;
  reference?: string;
  name?: string;
  email?: string;
  status?: "confirmed" | "cancelled" | "past";
};

const STATUS = { confirmed: "Confirmed", cancelled: "Cancelled", past: "Time passed" };

/** The selection while choosing, and the saved booking afterwards. */
export function SummaryCard(props: Props) {
  const { startsAt, endsAt } = props;
  return (
    <div className={`summary${props.status === "cancelled" ? " summary-void" : ""}`}>
      <div className="summary-head">
        <h2>{props.title}</h2>
        {props.status && <span className={`badge badge-${props.status}`}>{STATUS[props.status]}</span>}
      </div>

      <div className={`summary-when${startsAt ? "" : " summary-empty"}`}>
        <span className="summary-icon">
          <CalendarIcon />
        </span>
        {startsAt && endsAt ? (
          <div>
            <p className="summary-time">{time(startsAt)}</p>
            <p>{longDay(startsAt)}</p>
            <p className="summary-sub">until {time(endsAt)}, India time (IST)</p>
          </div>
        ) : (
          <div>
            <p className="summary-prompt">Choose a time</p>
            <p className="summary-sub">Your appointment will show here</p>
          </div>
        )}
      </div>

      <dl className="summary-rows">
        <div>
          <dt>Service</dt>
          <dd>{props.serviceName ?? <span className="muted">Not chosen yet</span>}</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>30 minutes</dd>
        </div>
        {props.name && (
          <div>
            <dt>Booked for</dt>
            <dd>
              {props.name}
              <br />
              <span className="muted">{props.email}</span>
            </dd>
          </div>
        )}
        {props.reference && (
          <div>
            <dt>Reference</dt>
            <dd className="summary-ref">{props.reference}</dd>
          </div>
        )}
        <div className="summary-total">
          <dt>{props.status === "cancelled" ? "To pay" : "Diagnostic fee"}</dt>
          <dd>
            {props.status === "cancelled" ? (
              "Nothing"
            ) : props.pricePaise ? (
              price(props.pricePaise)
            ) : (
              <span className="muted">—</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

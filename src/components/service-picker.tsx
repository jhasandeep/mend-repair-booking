import { price } from "../lib/format.ts";
import type { Service } from "../lib/types.ts";
import { CheckIcon, LaptopIcon, PhoneIcon } from "./icons.tsx";

/** Plain-language help for choosing. Names, prices and durations come from the server. */
const GUIDE: Record<string, { examples: string; icon: () => React.ReactNode }> = {
  "phone-diagnosis": {
    examples: "Cracked screen, battery draining, won’t charge, camera or speaker faults.",
    icon: PhoneIcon,
  },
  "laptop-diagnosis": {
    examples: "Won’t switch on, running hot or slow, keyboard, screen or charging faults.",
    icon: LaptopIcon,
  },
};

type Props = {
  services: Service[];
  value: string;
  error?: string;
  onChange: (id: string) => void;
  /** Chosen with a mouse or finger. Arrow keys only browse, so they don't count. */
  onPick: () => void;
};

export function ServicePicker({ services, value, error, onChange, onPick }: Props) {
  return (
    <fieldset aria-describedby={error ? "service-note service-error" : "service-note"}>
      <legend className="sr-only">Service</legend>
      <div className="services">
        {services.map((service) => {
          const guide = GUIDE[service.id];
          const Icon = guide?.icon ?? PhoneIcon;
          return (
            <label key={service.id} className="choice service">
              <input
                type="radio"
                name="service"
                value={service.id}
                checked={value === service.id}
                onChange={() => onChange(service.id)}
                onClick={(event) => event.detail > 0 && onPick()}
                aria-invalid={Boolean(error)}
              />
              <span className="choice-mark">
                <CheckIcon size={14} />
              </span>
              <span className="service-icon">
                <Icon />
              </span>
              <span className="service-name">{service.name}</span>
              <span className="service-price">
                {price(service.pricePaise)}
                <small> · {service.durationMinutes} min</small>
              </span>
              <span className="service-examples">{guide?.examples}</span>
            </label>
          );
        })}
      </div>
      <p id="service-note" className="note">
        This fee covers finding the fault. It is not the repair price: any repair is quoted
        separately.
      </p>
      {error && (
        <p id="service-error" className="field-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

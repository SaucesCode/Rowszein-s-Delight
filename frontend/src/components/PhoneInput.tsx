import { Check } from "lucide-react";
import { extractPhSubscriber, formatPhSubscriber, isValidPhMobile, toLockedPhValue } from "@/lib/phone";

interface PhoneInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Philippine mobile input with a locked, non-editable +63 prefix.
 * Accepts digits only; typing or pasting an 11-digit 09XX number or 10 digits after +63
 * normalizes seamlessly to +639XXXXXXXXX and caps at the exact PH mobile length.
 */
export default function PhoneInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  placeholder = "917 123 4567",
  disabled = false,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: PhoneInputProps) {
  const subscriber = extractPhSubscriber(value);
  const formatted = formatPhSubscriber(subscriber);
  const valid = isValidPhMobile(value);
  const entered = subscriber.length;

  return (
    <div
      className={`phone-input-wrap${ariaInvalid ? " is-invalid" : ""}${disabled ? " is-disabled" : ""}`}
    >
      <span className="phone-input-prefix num" aria-hidden="true">+63</span>
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        className="phone-input-field num"
        placeholder={placeholder}
        maxLength={14}
        disabled={disabled}
        value={formatted}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onChange={event => onChange(toLockedPhValue(event.target.value))}
        onBlur={onBlur}
      />
      {valid ? (
        <span className="phone-input-status is-valid" aria-hidden="true" title="Valid PH mobile number">
          <Check size={16} strokeWidth={2.5} />
        </span>
      ) : entered > 0 ? (
        <span className="phone-input-status num" aria-hidden="true">
          {Math.min(entered, 10)}/10
        </span>
      ) : null}
    </div>
  );
}

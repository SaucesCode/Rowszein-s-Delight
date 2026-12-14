import { useId, useState, type CSSProperties } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import PhoneInput from "@/components/PhoneInput";
import { PHONE_MESSAGE, normalisePhone } from "@/lib/orderCheckout";
import { FacebookMark } from "./ShopIcons";
import type { Contact } from "@/types/shopSettings.types";

type Field = "name" | "phone" | "message";
type Errors = Partial<Record<Field, string>>;

const MARKUP = /[<>]/;
const HAS_LETTER = /\p{L}/u;

function validateField(key: Field, name: string, phone: string, message: string): string | undefined {
  if (key === "name") {
    const trimmed = name.trim();
    if (!trimmed) return "Enter your name.";
    if (MARKUP.test(trimmed)) return "Leave out the < and > characters.";
    if (trimmed.length < 2) return "Enter at least 2 characters for your name.";
    if (!HAS_LETTER.test(trimmed)) return "Enter a valid name using letters.";
    return undefined;
  }
  if (key === "phone") {
    return normalisePhone(phone) ? undefined : PHONE_MESSAGE;
  }
  const trimmed = message.trim();
  if (!trimmed) return "Tell us what you'd like to ask or order.";
  if (MARKUP.test(trimmed)) return "Leave out the < and > characters.";
  if (trimmed.length < 5) return "Add a little more detail so we know how to help.";
  return undefined;
}

function validate(name: string, phone: string, message: string): Errors {
  const errors: Errors = {};
  for (const key of ["name", "phone", "message"] as Field[]) {
    const err = validateField(key, name, phone, message);
    if (err) errors[key] = err;
  }
  return errors;
}

/** Questions and bigger orders, sent through Messenger or email. */
export default function ContactSection({ contact }: { contact: Contact }) {
  const ids = useId();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [note, setNote] = useState<string | null>(null);

  const body = () => `Hi Rowszein's Delight!\n\nName: ${name.trim()}\nPhone: ${normalisePhone(phone) ?? phone.trim()}\n\n${message.trim()}`;

  const check = () => {
    const found = validate(name, phone, message);
    setErrors(found);
    const first = (["name", "phone", "message"] as Field[]).find(field => found[field]);
    if (first) document.getElementById(`${ids}-${first}`)?.focus();
    return !first;
  };

  const sendMessenger = () => {
    if (!check()) return;
    window.open(contact.messenger_url, "_blank", "noopener,noreferrer");
    if (!navigator.clipboard) {
      setNote("Messenger is open. Type your message there.");
      return;
    }
    navigator.clipboard.writeText(body()).then(
      () => setNote("Your message is copied. Paste it into the Messenger chat."),
      () => setNote("Messenger is open. Type your message there."),
    );
  };

  const sendEmail = () => {
    if (!check()) return;
    const subject = encodeURIComponent(`Question from ${name.trim()}`);
    window.location.href = `mailto:${contact.email}?subject=${subject}&body=${encodeURIComponent(body())}`;
  };

  const field = (key: Field) => ({
    id: `${ids}-${key}`,
    "aria-invalid": !!errors[key],
    "aria-describedby": errors[key] ? `${ids}-${key}-error` : undefined,
  });

  const onFieldBlur = (key: Field) => {
    const err = validateField(key, name, phone, message);
    setErrors(current => (current[key] === err ? current : { ...current, [key]: err }));
  };

  const recheckIfErrored = (key: Field, nextName: string, nextPhone: string, nextMessage: string) => {
    if (errors[key]) {
      const err = validateField(key, nextName, nextPhone, nextMessage);
      setErrors(current => ({ ...current, [key]: err }));
    }
  };

  return (
    <section id="contact" className="shop-contact" aria-labelledby={`${ids}-title`}>
      <div className="shop-contact-intro" data-reveal="">
        <h2 id={`${ids}-title`} className="shop-contact-title">Questions, or ordering for a party?</h2>
        <p>Send us a message and tell us what you need. We reply on Messenger{contact.email ? " or by email" : ""}.</p>
        <ul className="shop-contact-ways">
          <li>
            <a href={contact.messenger_url} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden="true" />
              <span>Message us on Messenger</span>
            </a>
          </li>
          {contact.facebook_url && (
            <li>
              <a href={contact.facebook_url} target="_blank" rel="noopener noreferrer">
                <FacebookMark size={20} />
                <span>Our Facebook page</span>
              </a>
            </li>
          )}
          {contact.phone && (
            <li>
              <a href={`tel:${contact.phone.replace(/[^+0-9]/g, "")}`}>
                <Phone size={20} aria-hidden="true" />
                <span>{contact.phone}</span>
              </a>
            </li>
          )}
          {contact.email && (
            <li>
              <a href={`mailto:${contact.email}`}>
                <Mail size={20} aria-hidden="true" />
                <span>{contact.email}</span>
              </a>
            </li>
          )}
        </ul>
      </div>

      <form
        className="shop-contact-form"
        data-reveal=""
        style={{ "--reveal-i": 1 } as CSSProperties}
        noValidate
        onSubmit={event => {
          event.preventDefault();
          sendMessenger();
        }}
      >
        <div className="shop-contact-pair">
          <div>
            <label htmlFor={`${ids}-name`} className="field-label">Your name</label>
            <input
              {...field("name")}
              className="field-input"
              autoComplete="name"
              maxLength={100}
              required
              placeholder="e.g. Ana Cruz"
              value={name}
              onChange={event => {
                const next = event.target.value;
                setName(next);
                recheckIfErrored("name", next, phone, message);
              }}
              onBlur={() => onFieldBlur("name")}
            />
            {errors.name && <p id={`${ids}-name-error`} className="field-error">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor={`${ids}-phone`} className="field-label">Mobile number</label>
            <PhoneInput
              id={`${ids}-phone`}
              value={phone}
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={errors.phone ? `${ids}-phone-error` : undefined}
              onChange={next => {
                setPhone(next);
                recheckIfErrored("phone", name, next, message);
              }}
              onBlur={() => onFieldBlur("phone")}
            />
            {errors.phone && <p id={`${ids}-phone-error`} className="field-error">{errors.phone}</p>}
          </div>
        </div>
        <div>
          <label htmlFor={`${ids}-message`} className="field-label">Message</label>
          <textarea
            {...field("message")}
            className="field-input"
            rows={4}
            maxLength={1000}
            required
            value={message}
            placeholder="For example: two dozen for a birthday on Saturday afternoon."
            onChange={event => {
              const next = event.target.value;
              setMessage(next);
              recheckIfErrored("message", name, phone, next);
            }}
            onBlur={() => onFieldBlur("message")}
          />
          {message.length > 0 && !errors.message && (
            <p className="field-hint num">{message.length}/1000</p>
          )}
          {errors.message && <p id={`${ids}-message-error`} className="field-error">{errors.message}</p>}
        </div>
        <div className="shop-contact-actions">
          <button type="submit" className="btn-primary">Send on Messenger</button>
          {contact.email && <button type="button" className="btn-secondary" onClick={sendEmail}>Send by email</button>}
        </div>
        <p className="shop-contact-note" role="status">{note}</p>
      </form>
    </section>
  );
}

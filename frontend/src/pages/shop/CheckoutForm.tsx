import type { ReactNode } from "react";
import PhoneInput from "@/components/PhoneInput";
import {
  allowedDeliveryDates,
  allowedMeetupDates,
  meetupTimes,
  offerablePlaces,
  type CheckoutField,
  type CheckoutForm as Form,
} from "@/lib/orderCheckout";
import { PAYMENT_LABELS, cutoffSentence, feeLabel, formatTime } from "@/lib/shopSettings";
import { formatPeso } from "@/pages/dashboard/report-format";
import type { Fulfilment } from "@/types/order.types";
import type { PublicShopSettings } from "@/types/shopSettings.types";
import CheckoutCalendar from "./CheckoutCalendar";

export const PRIVACY_NOTICE =
  "We use your name, number and address only to confirm and deliver this order. We clear them 90 days after delivery.";

const MAX_CALENDAR_DAYS = 31;

interface CheckoutFormProps {
  ids: string;
  form: Form;
  errors: Partial<Record<CheckoutField, string>>;
  settings: PublicShopSettings;
  now: Date;
  subtotal: number;
  onChange: (field: CheckoutField, value: string) => void;
  onBlur?: (field: CheckoutField) => void;
  onFulfilment: (mode: Fulfilment) => void;
}

/** Delivery or meet-up details: who, where, when and how they'd like to pay. Every message sits next to its field. */
export default function CheckoutForm({ ids, form, errors, settings, now, subtotal, onChange, onBlur, onFulfilment }: CheckoutFormProps) {
  const fid = (field: CheckoutField) => `${ids}-${field}`;
  const describedBy = (field: CheckoutField, hint?: boolean) =>
    [errors[field] ? `${fid(field)}-error` : null, hint ? `${fid(field)}-hint` : null].filter(Boolean).join(" ") || undefined;
  const control = (field: CheckoutField, hint?: boolean) => ({
    id: fid(field),
    name: field,
    value: form[field],
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": describedBy(field, hint),
  });
  const message = (field: CheckoutField) =>
    errors[field] ? <p id={`${fid(field)}-error`} className="field-error">{errors[field]}</p> : null;

  const places = offerablePlaces(settings, now);
  const hasDelivery = settings.towns.length > 0;
  const hasMeetup = places.length > 0;
  const isMeetup = form.fulfilment === "meetup" && hasMeetup;

  const days = allowedDeliveryDates(settings, now, MAX_CALENDAR_DAYS);
  const town = settings.towns.find(option => String(option.id) === form.town);
  const fee = isMeetup ? "0.00" : (town?.fee ?? null);

  const place = places.find(option => String(option.id) === form.meetup_place);
  const meetupDays = place ? allowedMeetupDates(settings, place, now, MAX_CALENDAR_DAYS) : [];
  const slots = place && form.delivery_date ? meetupTimes(place, form.delivery_date, now) : [];

  return (
    <div className="checkout-fields">
      <Field label="Your name" htmlFor={fid("customer_name")}>
        <input {...control("customer_name")} className="field-input" autoComplete="name" maxLength={80} required
          placeholder="e.g. Ana Cruz"
          onChange={event => onChange("customer_name", event.target.value)}
          onBlur={() => onBlur?.("customer_name")} />
        {message("customer_name")}
      </Field>

      <Field label="Mobile number" htmlFor={fid("phone")}>
        <PhoneInput
          id={fid("phone")}
          name="phone"
          value={form.phone}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={describedBy("phone", true)}
          onChange={value => onChange("phone", value)}
          onBlur={() => onBlur?.("phone")}
        />
        <p id={`${fid("phone")}-hint`} className="field-hint">
          Locked to +63 · 10 digits after +63 (same as 11-digit 09XX number). We'll text or call to confirm.
        </p>
        {message("phone")}
      </Field>

      {hasDelivery && hasMeetup && (
        <fieldset className="checkout-payment">
          <legend className="field-label">How you'll get it</legend>
          <div className="checkout-payment-options">
            {([["delivery", "Delivery"], ["meetup", "Meet-up"]] as const).map(([mode, label]) => (
              <label key={mode} className="checkout-payment-option">
                <input
                  type="radio"
                  name={`${ids}-fulfilment`}
                  value={mode}
                  checked={form.fulfilment === mode}
                  onChange={() => onFulfilment(mode)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {isMeetup ? (
        <>
          <fieldset
            className="checkout-payment"
            aria-describedby={errors.meetup_place ? `${fid("meetup_place")}-error` : undefined}
          >
            <legend className="field-label">Meet-up place</legend>
            <div className="checkout-choice-stack">
              {places.map((option, index) => (
                <label key={option.id} className="checkout-choice-card">
                  <input
                    type="radio"
                    name={`${ids}-meetup-place`}
                    id={index === 0 ? fid("meetup_place") : undefined}
                    value={String(option.id)}
                    checked={form.meetup_place === String(option.id)}
                    aria-invalid={index === 0 && errors.meetup_place ? true : undefined}
                    onChange={() => onChange("meetup_place", String(option.id))}
                  />
                  <span className="checkout-choice-copy">
                    <span className="checkout-choice-title">{option.name}</span>
                    {option.note && <span className="checkout-choice-meta">{option.note}</span>}
                  </span>
                </label>
              ))}
            </div>
            {message("meetup_place")}
          </fieldset>

          <div className="checkout-field">
            <span className="field-label">Meet-up day</span>
            <CheckoutCalendar
              id={fid("delivery_date")}
              label="Meet-up day"
              value={form.delivery_date}
              allowedDates={meetupDays}
              now={now}
              disabled={!place}
              emptyPrompt={place ? "No meet-up days open at this spot right now." : "Pick a meet-up place above to see open days."}
              invalid={!!errors.delivery_date}
              describedBy={describedBy("delivery_date", true)}
              onChange={date => onChange("delivery_date", date)}
            />
            <p id={`${fid("delivery_date")}-hint`} className="field-hint">
              {cutoffSentence(settings.lead_days, settings.order_cutoff)}
            </p>
            {message("delivery_date")}
          </div>

          <fieldset
            className="checkout-payment"
            aria-describedby={errors.meetup_time ? `${fid("meetup_time")}-error` : undefined}
          >
            <legend className="field-label">Meet-up time</legend>
            {!place || !form.delivery_date ? (
              <p id={fid("meetup_time")} tabIndex={-1} className="checkout-slots-empty">
                {place ? "Pick a meet-up day to see available times." : "Pick a place and day first."}
              </p>
            ) : slots.length === 0 ? (
              <p id={fid("meetup_time")} tabIndex={-1} className="checkout-slots-empty">
                No times left on that day. Pick another day above.
              </p>
            ) : (
              <div className="checkout-time-grid" role="group" aria-label="Meet-up time">
                {slots.map((slot, index) => {
                  const active = form.meetup_time === slot;
                  return (
                    <button
                      key={slot}
                      id={index === 0 ? fid("meetup_time") : undefined}
                      type="button"
                      className={`checkout-time-chip num${active ? " is-selected" : ""}`}
                      aria-pressed={active}
                      aria-invalid={index === 0 && errors.meetup_time ? true : undefined}
                      onClick={() => onChange("meetup_time", slot)}
                    >
                      {formatTime(slot)}
                    </button>
                  );
                })}
              </div>
            )}
            {message("meetup_time")}
          </fieldset>
        </>
      ) : (
        <>
          {settings.towns.length <= 6 ? (
            <fieldset
              className="checkout-payment"
              aria-describedby={errors.town ? `${fid("town")}-error` : undefined}
            >
              <legend className="field-label">Town</legend>
              <div className="checkout-choice-stack">
                {settings.towns.map((option, index) => (
                  <label key={option.id} className="checkout-choice-card">
                    <input
                      type="radio"
                      name={`${ids}-town`}
                      id={index === 0 ? fid("town") : undefined}
                      value={String(option.id)}
                      checked={form.town === String(option.id)}
                      aria-invalid={index === 0 && errors.town ? true : undefined}
                      onChange={() => onChange("town", String(option.id))}
                    />
                    <span className="checkout-choice-row">
                      <span className="checkout-choice-title">{option.name}</span>
                      <span className="checkout-choice-fee num">{feeLabel(option.fee)}</span>
                    </span>
                  </label>
                ))}
              </div>
              {message("town")}
            </fieldset>
          ) : (
            <Field label="Town" htmlFor={fid("town")}>
              <select {...control("town")} className="field-input" onChange={event => onChange("town", event.target.value)}>
                <option value="">Choose your town</option>
                {settings.towns.map(option => (
                  <option key={option.id} value={option.id}>{option.name} ({feeLabel(option.fee).toLowerCase()})</option>
                ))}
              </select>
              {message("town")}
            </Field>
          )}

          <Field label="Address and landmark" htmlFor={fid("address")}>
            <textarea {...control("address", form.address.length > 140)} className="field-input" rows={2} maxLength={200} autoComplete="street-address" required
              placeholder="House number, street, barangay, and a landmark"
              onChange={event => onChange("address", event.target.value)}
              onBlur={() => onBlur?.("address")} />
            {form.address.length > 140 && (
              <p id={`${fid("address")}-hint`} className="field-hint num">{form.address.length}/200</p>
            )}
            {message("address")}
          </Field>

          <div className="checkout-field">
            <span className="field-label">Delivery day</span>
            <CheckoutCalendar
              id={fid("delivery_date")}
              label="Delivery day"
              value={form.delivery_date}
              allowedDates={days}
              now={now}
              emptyPrompt="No delivery days open right now. Message us on Messenger."
              invalid={!!errors.delivery_date}
              describedBy={describedBy("delivery_date", true)}
              onChange={date => onChange("delivery_date", date)}
            />
            <p id={`${fid("delivery_date")}-hint`} className="field-hint">
              {cutoffSentence(settings.lead_days, settings.order_cutoff)}
            </p>
            {message("delivery_date")}
          </div>
        </>
      )}

      {settings.payment_methods.length > 0 && (
        <fieldset className="checkout-payment" aria-describedby={errors.payment_method ? `${fid("payment_method")}-error` : undefined}>
          <legend className="field-label">How you'd like to pay</legend>
          <div className="checkout-payment-options">
            {settings.payment_methods.map((method, index) => (
              <label key={method} className="checkout-payment-option">
                <input
                  type="radio"
                  name={`${ids}-payment`}
                  id={index === 0 ? fid("payment_method") : undefined}
                  value={method}
                  checked={form.payment_method === method}
                  aria-invalid={index === 0 && errors.payment_method ? true : undefined}
                  onChange={() => onChange("payment_method", method)}
                />
                <span>{PAYMENT_LABELS[method]}</span>
              </label>
            ))}
          </div>
          {message("payment_method")}
        </fieldset>
      )}

      <Field label="Note for us (optional)" htmlFor={fid("note")}>
        <textarea {...control("note", form.note.length > 0)} className="field-input" rows={2} maxLength={300}
          placeholder="Gate code, a birthday message, anything we should know"
          onChange={event => onChange("note", event.target.value)}
          onBlur={() => onBlur?.("note")} />
        {form.note.length > 0 && (
          <p id={`${fid("note")}-hint`} className="field-hint num">{form.note.length}/300</p>
        )}
        {message("note")}
      </Field>

      <dl className="checkout-totals">
        <div><dt>Your order</dt><dd className="num">{formatPeso(subtotal)}</dd></div>
        <div>
          <dt>{isMeetup ? "Meet-up" : "Delivery"}</dt>
          <dd>
            {isMeetup
              ? "Free"
              : town
                ? (fee === null ? "Confirmed when we reply" : Number(fee) === 0 ? "Free" : formatPeso(Number(fee)))
                : "Choose your town"}
          </dd>
        </div>
        <div className="checkout-total">
          <dt>Total</dt>
          <dd className="num">{formatPeso(subtotal + (fee === null ? 0 : Number(fee)))}{!isMeetup && fee === null ? " + delivery" : ""}</dd>
        </div>
      </dl>

      <p className="checkout-privacy">{PRIVACY_NOTICE}</p>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="checkout-field">
      <label htmlFor={htmlFor} className="field-label">{label}</label>
      {children}
    </div>
  );
}

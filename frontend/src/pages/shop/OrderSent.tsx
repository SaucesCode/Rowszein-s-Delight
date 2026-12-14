import type { Ref } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Copy, Download, MessageCircle } from "lucide-react";
import { extractPhSubscriber, formatPhSubscriber, isValidPhMobile } from "@/lib/phone";
import { formatPeso } from "@/pages/dashboard/report-format";
import type { PlacedOrder } from "@/types/order.types";

interface OrderSentProps {
  order: PlacedOrder;
  phone: string;
  headingRef: Ref<HTMLHeadingElement>;
  savingCard: boolean;
  cardNote: string | null;
  onSaveCard: () => void;
  onCopyLink: () => void;
  onMessageOrder: () => void;
  onDone: () => void;
  /** Shown when this is an earlier order a retry tried to change; the picture is then not offered. */
  notice?: string;
}

/** What the customer sees right after sending: their real order number and where to check on it. */
export default function OrderSent({
  order,
  phone,
  headingRef,
  savingCard,
  cardNote,
  onSaveCard,
  onCopyLink,
  onMessageOrder,
  onDone,
  notice,
}: OrderSentProps) {
  const formattedPhone = isValidPhMobile(phone) ? `+63 ${formatPhSubscriber(extractPhSubscriber(phone))}` : phone;

  return (
    <div className="order-sent">
      <CheckCircle2 className="order-sent-icon" size={40} aria-hidden="true" />
      <h3 ref={headingRef} tabIndex={-1} className="order-sent-title">{notice ? "Already sent" : "Order sent"}</h3>
      <p className="order-sent-number num">{order.number}</p>
      {notice && <p className="checkout-problems" role="alert">{notice}</p>}
      <p>
        We'll confirm by text or call on <strong className="num">{formattedPhone}</strong>.{" "}
        {order.fulfilment_line} · {formatPeso(Number(order.total))}
        {order.delivery_fee === null ? " plus delivery." : "."}
      </p>
      {order.fulfilment === "meetup" && order.meetup_place_note && (
        <p className="box-sheet-help">{order.meetup_place_note}</p>
      )}
      <div className="order-sent-actions">
        <Link className="btn-primary" to={`/order/${order.token}`}>Check your order</Link>
        {!notice && (
          <button type="button" className="btn-secondary" onClick={onSaveCard} disabled={savingCard} aria-busy={savingCard}>
            <Download size={18} aria-hidden="true" />
            {savingCard ? "Saving…" : "Save a picture"}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={onCopyLink}>
          <Copy size={18} aria-hidden="true" />
          Copy tracking link
        </button>
        <button type="button" className="btn-secondary" onClick={onMessageOrder}>
          <MessageCircle size={18} aria-hidden="true" />
          Send # on Messenger
        </button>
      </div>
      <p className="box-sheet-help" role="status">{cardNote ?? "Keep the link to check whether we've confirmed it."}</p>
      <button type="button" className="link-button" onClick={onDone}>Back to the shop</button>
    </div>
  );
}

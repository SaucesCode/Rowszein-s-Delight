import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, Copy, MessageCircle, RefreshCw, Wallet } from "lucide-react";
import { useOrderStatus } from "@/hooks/useOrders";
import { useShopSettings } from "@/hooks/useShopSettings";
import { shopContact } from "@/lib/shopSettings";
import { formatPeso } from "@/pages/dashboard/report-format";
import { OrderRequestError } from "@/services/order.service";
import type { OrderStatus, PublicOrder } from "@/types/order.types";
import "./shop/shop.css";
import "./shop/checkout.css";

const STATUS_TEXT: Record<OrderStatus, { label: string; line: string }> = {
  waiting: { label: "Waiting for confirmation", line: "We've got your order. We'll text or call you to confirm it." },
  confirmed: { label: "Confirmed", line: "Your order is confirmed. See you on delivery day." },
  declined: { label: "Sorry, we can't do this one", line: "We couldn't take this order." },
  cancelled: { label: "Cancelled", line: "This order was cancelled." },
};

/** The customer's page for one order, found by the link they got after sending it. */
export default function OrderStatusPage() {
  const { token = "" } = useParams();
  const query = useOrderStatus(token);
  const settings = useShopSettings();
  const contact = shopContact(settings.data);

  return (
    <div className="shop order-status-page">
      <Link className="order-status-brand" to="/">Rowszein's Delight</Link>
      <main className="order-status-card" aria-busy={query.isPending}>
        {query.isPending ? (
          <>
            <span className="skeleton block h-8 w-48" aria-hidden="true" />
            <span className="skeleton block h-32 w-full" aria-hidden="true" />
            <span className="sr-only" role="status">Loading your order</span>
          </>
        ) : query.isError ? (
          <div role="alert">
            <h1>{query.error instanceof OrderRequestError && query.error.status === 404 ? "We couldn't find this order" : "Your order didn't load"}</h1>
            <p>
              {query.error instanceof OrderRequestError && query.error.status === 404
                ? "Check the link, or message us with your order number."
                : "Check your connection, then try again."}
            </p>
            <div className="order-status-actions">
              {!(query.error instanceof OrderRequestError && query.error.status === 404) && (
                <button type="button" className="btn-primary" onClick={() => void query.refetch()}>Try again</button>
              )}
              <a className="btn-secondary" href={contact.messenger_url} target="_blank" rel="noopener noreferrer">Message us</a>
            </div>
          </div>
        ) : (
          <OrderDetails
            order={query.data}
            messengerUrl={contact.messenger_url}
            refreshing={query.isFetching}
            onRefresh={() => void query.refetch()}
          />
        )}
      </main>
    </div>
  );
}

function OrderDetails({
  order,
  messengerUrl,
  refreshing,
  onRefresh,
}: {
  order: PublicOrder;
  messengerUrl: string;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);
  const text = STATUS_TEXT[order.status];
  const isMeetup = order.fulfilment === "meetup";
  const statusLine = order.status === "confirmed" && isMeetup ? "Your order is confirmed. See you at the meet-up." : text.line;
  const instructions = order.status === "confirmed" ? (order.payment_instructions ?? "").trim() : "";

  useEffect(() => {
    document.title = `Order ${order.number} | Rowszein's Delight`;
  }, [order.number]);

  const copyInstructions = () => {
    if (!instructions || !navigator.clipboard) return;
    navigator.clipboard.writeText(instructions).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }, () => {});
  };

  const copyNumber = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(order.number).then(() => {
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 2500);
    }, () => {});
  };

  const activeProgress = order.status === "waiting" || order.status === "confirmed";

  return (
    <>
      <div className="order-status-head">
        <div className="order-status-number-row">
          <span className="order-status-number num">{order.number}</span>
          <button
            type="button"
            className="btn-ghost order-number-copy"
            onClick={copyNumber}
            aria-label={copiedNumber ? "Order number copied" : `Copy order number ${order.number}`}
          >
            {copiedNumber ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            <span>{copiedNumber ? "Copied" : "Copy #"}</span>
          </button>
        </div>
        <span className={`status-pill is-${order.status}`}>{text.label}</span>
      </div>

      {activeProgress && (
        <ol className="order-progress" aria-label="Order progress">
          <li className="order-progress-step is-done">
            <span className="order-progress-dot" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
            <span>Order sent</span>
          </li>
          <li className={`order-progress-step${order.status === "confirmed" ? " is-done" : " is-current"}`}>
            <span className="order-progress-dot" aria-hidden="true">
              {order.status === "confirmed" ? <Check size={12} strokeWidth={3} /> : "2"}
            </span>
            <span>{order.status === "confirmed" ? "Confirmed" : "Waiting for confirmation"}</span>
          </li>
        </ol>
      )}

      <h1>{order.customer_first_name ? `Thanks, ${order.customer_first_name}.` : "Your order"}</h1>
      <p>{statusLine}</p>
      {order.status === "waiting" && (
        <div className="order-refresh-row">
          <button type="button" className="btn-ghost order-refresh-btn" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}>
            <RefreshCw size={15} className={refreshing ? "spin-icon" : undefined} aria-hidden="true" />
            {refreshing ? "Checking…" : "Refresh status"}
          </button>
        </div>
      )}
      {order.owner_message && <p className="order-status-message">{order.owner_message}</p>}
      <p><strong>{order.fulfilment_line}</strong></p>
      {isMeetup && order.meetup_place_note && <p className="field-hint">{order.meetup_place_note}</p>}
      {instructions && (
        <section className="order-payment-box" aria-label="How to pay">
          <div className="order-payment-head">
            <h2 className="order-payment-title">
              <Wallet size={18} aria-hidden="true" /> How to pay
            </h2>
            <button type="button" className="btn-ghost order-payment-copy" onClick={copyInstructions}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? "Copied" : "Copy details"}
            </button>
          </div>
          <p className="order-payment-text">{instructions}</p>
        </section>
      )}
      <ul className="order-status-lines" aria-label="What you ordered">
        {order.boxes.map((box, index) => (
          <li key={`box-${index}`}>
            <span>
              {box.name}
              <small>{box.contents.map(content => `${content.quantity} ${content.product_name}`).join(", ")}</small>
            </span>
            <span className="num">{formatPeso(Number(box.price))}</span>
          </li>
        ))}
        {order.items.map(line => (
          <li key={line.product}>
            <span>{line.quantity} × {line.name}</span>
            <span className="num">{formatPeso(Number(line.line_total))}</span>
          </li>
        ))}
      </ul>
      <dl className="checkout-totals">
        <div>
          <dt>{isMeetup ? "Meet-up" : "Delivery"}</dt>
          <dd>{order.delivery_fee === null ? "Confirmed when we reply" : Number(order.delivery_fee) === 0 ? "Free" : formatPeso(Number(order.delivery_fee))}</dd>
        </div>
        <div className="checkout-total"><dt>Total</dt><dd className="num">{formatPeso(Number(order.total))}</dd></div>
      </dl>
      <div className="order-status-actions">
        <a className="btn-secondary" href={messengerUrl} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} aria-hidden="true" /> Message us
        </a>
        <Link className="link-button" to="/">Back to the shop</Link>
      </div>
    </>
  );
}

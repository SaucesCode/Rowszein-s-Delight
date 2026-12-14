import type { Ref } from "react";
import { BrandDonutIcon } from "@/pages/owner-home/OwnerHomeIcons";
import type { CartItem } from "@/hooks/useCart";
import { formatPeso } from "@/pages/dashboard/report-format";
import type { Fulfilment } from "@/types/order.types";
import { formatOrderTime } from "./order";
import { boxPrice, describeBox, type BoxLine } from "./useBoxOrder";

interface OrderCardProps {
  cardRef: Ref<HTMLDivElement>;
  boxes: BoxLine[];
  singles: CartItem[];
  total: number;
  deliveryFee: string | null;
  fulfilment: Fulfilment;
  fulfilmentLine: string;
  meetupNote: string;
  name: string;
  number: string;
  madeAt: Date;
}

/** A picture of a sent order the customer can keep. Rendered off screen only while saving. */
export default function OrderCard({
  cardRef,
  boxes,
  singles,
  total,
  deliveryFee,
  fulfilment,
  fulfilmentLine,
  meetupNote,
  name,
  number,
  madeAt,
}: OrderCardProps) {
  const feeText = fulfilment === "meetup"
    ? "Free"
    : deliveryFee === null
      ? "Confirmed when we reply"
      : Number(deliveryFee) === 0
        ? "Free"
        : formatPeso(Number(deliveryFee));

  return (
    <div className="order-card-stage" aria-hidden="true">
      <div ref={cardRef} className="order-card">
        <div className="order-card-brand">
          <BrandDonutIcon width={26} height={26} />
          <span>Rowszein's Delight</span>
        </div>
        <p className="order-card-title">Order for {name}</p>
        <p className="order-card-meta">{formatOrderTime(madeAt)} · Order {number}</p>
        <p className="order-card-meta"><strong>{fulfilmentLine}</strong></p>
        {fulfilment === "meetup" && meetupNote && <p className="order-card-meta">{meetupNote}</p>}
        <ul className="order-card-lines">
          {boxes.map(box => (
            <li key={box.key} className="order-card-box">
              <span>
                {box.name}
                <small>{describeBox(box.donuts)}</small>
              </span>
              <span className="num">{formatPeso(boxPrice(box))}</span>
            </li>
          ))}
          {singles.map(item => (
            <li key={item.product_id}>
              <span>{item.quantity} × {item.name}{item.partner ? ` (by ${item.partner})` : ""}</span>
              <span className="num">{formatPeso(item.price * item.quantity)}</span>
            </li>
          ))}
          <li>
            <span>{fulfilment === "meetup" ? "Meet-up" : "Delivery"}</span>
            <span className="num">{feeText}</span>
          </li>
        </ul>
        <p className="order-card-total">
          <span>Total</span>
          <strong className="num">{formatPeso(total)}{fulfilment !== "meetup" && deliveryFee === null ? " + delivery" : ""}</strong>
        </p>
        <p className="order-card-note">
          Sent to Rowszein's Delight. We'll text or call you to confirm.
        </p>
      </div>
    </div>
  );
}

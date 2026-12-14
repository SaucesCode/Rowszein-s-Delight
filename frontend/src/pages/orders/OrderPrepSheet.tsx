import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ClipboardList, Printer } from "lucide-react";
import { useOrderPrep } from "@/hooks/useOrders";
import { manilaDate } from "@/lib/dateRanges";
import { deliveryDayLabel } from "@/lib/orderCheckout";
import { formatPeso } from "@/pages/dashboard/report-format";

const PACKED_PREFIX = "rowszein-prep-packed:";

function loadPacked(date: string): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(`${PACKED_PREFIX}${date}`) ?? "[]");
    return Array.isArray(raw) ? raw.filter((item): item is number => typeof item === "number") : [];
  } catch {
    return [];
  }
}

function savePacked(date: string, ids: number[]): void {
  try {
    if (ids.length === 0) localStorage.removeItem(`${PACKED_PREFIX}${date}`);
    else localStorage.setItem(`${PACKED_PREFIX}${date}`, JSON.stringify(ids));
  } catch {
    // Storage blocked: local check-offs stay in memory for this visit.
  }
}

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

interface OrderPrepSheetProps {
  date: string;
  onDateChange: (nextDate: string) => void;
  onShowWaitingForDate: (targetDate: string) => void;
}

/** Daily baking & packing prep sheet aggregated from confirmed online orders for one day. */
export default function OrderPrepSheet({ date, onDateChange, onShowWaitingForDate }: OrderPrepSheetProps) {
  const today = manilaDate();
  const tomorrow = shiftIsoDate(today, 1);
  const query = useOrderPrep(date);
  const data = query.data;
  const [packedByDate, setPackedByDate] = useState<Record<string, number[]>>(() => ({ [date]: loadPacked(date) }));
  const packedIds = packedByDate[date] ?? loadPacked(date);
  const packedSet = new Set(packedIds);

  const togglePacked = (orderId: number) => {
    setPackedByDate(current => {
      const existing = current[date] ?? loadPacked(date);
      const next = existing.includes(orderId) ? existing.filter(id => id !== orderId) : [...existing, orderId];
      savePacked(date, next);
      return { ...current, [date]: next };
    });
  };

  const resetPacked = () => {
    savePacked(date, []);
    setPackedByDate(current => ({ ...current, [date]: [] }));
  };

  const packedCount = data ? data.orders.filter(order => packedSet.has(order.id)).length : 0;

  return (
    <div className="prep-sheet">
      <div className="prep-toolbar no-print">
        <div className="chip-row" role="group" aria-label="Quick day">
          <button type="button" className="chip" aria-pressed={date === today} onClick={() => onDateChange(today)}>
            Today
          </button>
          <button type="button" className="chip" aria-pressed={date === tomorrow} onClick={() => onDateChange(tomorrow)}>
            Tomorrow
          </button>
        </div>
        <div className="prep-toolbar-right">
          <label className="prep-date-field">
            <span className="sr-only">Prep sheet date</span>
            <input
              type="date"
              className="field-input prep-date-input"
              value={date}
              onChange={event => event.target.value && onDateChange(event.target.value)}
            />
          </label>
          <button type="button" className="btn-secondary prep-print-btn" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> Print
          </button>
        </div>
      </div>

      <h2 className="prep-day-heading">Prep sheet for {deliveryDayLabel(date)}</h2>

      {query.isPending ? (
        <div className="orders-list" aria-busy="true">
          <span className="skeleton block h-24 w-full" aria-hidden="true" />
          <span className="skeleton block h-48 w-full" aria-hidden="true" />
          <span className="sr-only" role="status">Loading prep sheet</span>
        </div>
      ) : query.isError ? (
        <div role="alert" className="card-surface p-6">
          <p>Couldn't load the prep sheet. Check the internet connection, then try again.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => void query.refetch()}>Try again</button>
        </div>
      ) : data ? (
        <>
          <div className="prep-stats">
            <div className="prep-stat">
              <span className="prep-stat-label">Confirmed orders</span>
              <strong className="prep-stat-value num">{data.confirmed_count}</strong>
            </div>
            <div className="prep-stat">
              <span className="prep-stat-label">Deliveries</span>
              <strong className="prep-stat-value num">{data.delivery_count}</strong>
            </div>
            <div className="prep-stat">
              <span className="prep-stat-label">Meet-ups</span>
              <strong className="prep-stat-value num">{data.meetup_count}</strong>
            </div>
          </div>

          {data.waiting_count > 0 && (
            <p className="orders-banner no-print" role="status">
              {data.waiting_count} {data.waiting_count === 1 ? "order is" : "orders are"} still waiting for confirmation for {deliveryDayLabel(date)}.{" "}
              <button type="button" className="link-button" onClick={() => onShowWaitingForDate(date)}>
                Review waiting orders
              </button>
            </p>
          )}

          {data.confirmed_count === 0 ? (
            <div className="orders-empty">
              <ClipboardList size={28} aria-hidden="true" />
              <p>No confirmed orders for {deliveryDayLabel(date)} yet.</p>
            </div>
          ) : (
            <div className="prep-grid">
              {data.donuts.length > 0 && (
                <section className="orders-card" aria-label="Donuts to bake">
                  <h3 className="orders-card-title">Donuts to bake</h3>
                  <table className="prep-table">
                    <thead>
                      <tr>
                        <th scope="col">Donut</th>
                        <th scope="col" className="num">Total</th>
                        <th scope="col" className="num">Singles</th>
                        <th scope="col" className="num">In boxes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.donuts.map(row => (
                        <tr key={row.product}>
                          <td>{row.name}</td>
                          <td className="num"><strong>{row.total_quantity}</strong></td>
                          <td className="num">{row.singles}</td>
                          <td className="num">{row.in_boxes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {(data.boxes.length > 0 || data.partner_items.length > 0) && (
                <div className="prep-side-stack">
                  {data.boxes.length > 0 && (
                    <section className="orders-card" aria-label="Boxes to pack">
                      <h3 className="orders-card-title">Boxes to pack</h3>
                      <ul className="prep-simple-list">
                        {data.boxes.map(box => (
                          <li key={`${box.size}-${box.name}`}>
                            <span>{box.name}</span>
                            <strong className="num">{box.count} ×</strong>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {data.partner_items.length > 0 && (
                    <section className="orders-card" aria-label="Partner treats to collect">
                      <h3 className="orders-card-title">Partner treats to collect</h3>
                      <ul className="prep-simple-list">
                        {data.partner_items.map(item => (
                          <li key={`${item.partner}-${item.product}`}>
                            <span>
                              {item.name}
                              <small className="prep-item-sub">by {item.partner}</small>
                            </span>
                            <strong className="num">{item.total_quantity} ×</strong>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}

              <section className="orders-card prep-orders-card" aria-label="Packing checklist">
                <div className="prep-checklist-head">
                  <h3 className="orders-card-title">Packing checklist ({data.orders.length})</h3>
                  <div className="prep-checklist-meta no-print">
                    <span className="orders-row-meta num">{packedCount}/{data.orders.length} packed</span>
                    {packedCount > 0 && (
                      <button type="button" className="link-button" onClick={resetPacked}>Reset</button>
                    )}
                  </div>
                </div>
                <ul className="prep-order-list">
                  {data.orders.map(order => {
                    const isPacked = packedSet.has(order.id);
                    return (
                      <li key={order.id} className={`prep-order-item${isPacked ? " is-packed" : ""}`}>
                        <label className="prep-check-label no-print">
                          <input
                            type="checkbox"
                            className="prep-check-input"
                            checked={isPacked}
                            aria-label={`Mark ${order.number} as packed`}
                            onChange={() => togglePacked(order.id)}
                          />
                        </label>
                        <Link to={`/orders/${order.id}`} className="prep-order-row">
                          <span className="orders-row-main">
                            <span className="orders-row-number num">
                              {order.number} · {order.customer_name || "Customer"}
                            </span>
                            <span className="orders-row-meta">{order.fulfilment_line}</span>
                            {order.note && <span className="prep-order-note">Note: {order.note}</span>}
                          </span>
                          <span className="orders-row-side">
                            <span className="orders-row-meta num">
                              {[order.box_count ? `${order.box_count} box${order.box_count === 1 ? "" : "es"}` : "",
                                order.item_count ? `${order.item_count} item${order.item_count === 1 ? "" : "s"}` : ""]
                                .filter(Boolean).join(" · ")}
                            </span>
                            <span className="num">{formatPeso(Number(order.total))}</span>
                          </span>
                          <ChevronRight size={18} aria-hidden="true" className="orders-row-chevron no-print" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

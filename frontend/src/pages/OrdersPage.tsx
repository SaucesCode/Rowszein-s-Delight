import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ClipboardList, Inbox, List, Search, X } from "lucide-react";
import { useOrders } from "@/hooks/useOrders";
import { manilaDate } from "@/lib/dateRanges";
import { formatPeso } from "@/pages/dashboard/report-format";
import type { OrderFilter } from "@/types/order.types";
import OrderPrepSheet from "./orders/OrderPrepSheet";
import { FILTERS, STATUS_LABELS } from "./orders/orderLabels";
import "./orders/orders.css";

type OrdersTab = "list" | "prep";

/** Orders customers sent from the shop, newest first, plus a daily baking/packing prep sheet. */
export default function OrdersPage() {
  const [tab, setTab] = useState<OrdersTab>("list");
  const [filter, setFilter] = useState<OrderFilter>("waiting");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [prepDate, setPrepDate] = useState(() => manilaDate());

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useOrders(filter, page, search, deliveryDate);
  const data = query.data;
  const hasFilters = !!search || !!deliveryDate;

  const choose = (next: OrderFilter) => {
    setFilter(next);
    setPage(1);
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setDeliveryDate("");
    setPage(1);
  };

  const showWaitingForDate = (targetDate: string) => {
    setFilter("waiting");
    setDeliveryDate(targetDate);
    setPage(1);
    setTab("list");
  };

  return (
    <div className="orders-page">
      <header className="page-head orders-head-row">
        <div>
          <h1 className="type-page">Orders</h1>
          <p className="page-lede">Orders customers sent from the shop. Confirm one to record it as a sale, or open the Prep sheet to bake and pack by day.</p>
        </div>
        <div className="chip-row no-print" role="group" aria-label="Orders view">
          <button type="button" className="chip" aria-pressed={tab === "list"} onClick={() => setTab("list")}>
            <List size={16} aria-hidden="true" /> Orders list
          </button>
          <button type="button" className="chip" aria-pressed={tab === "prep"} onClick={() => setTab("prep")}>
            <ClipboardList size={16} aria-hidden="true" /> Prep sheet
          </button>
        </div>
      </header>

      {data?.email_problem && (
        <p className="orders-banner no-print" role="status">
          {data.email_problem_text === "No email address set" ? (
            <>New-order emails can't be sent yet: set the address in <Link to="/settings">Shop settings</Link>, under Contact.</>
          ) : (
            <>
              New-order emails aren't reaching you ({data.email_problem_text}). Check "New-order emails go to" in{" "}
              <Link to="/settings">Shop settings</Link>; with Resend's free plan it must be your Resend account's address.
            </>
          )}
        </p>
      )}

      {tab === "prep" ? (
        <OrderPrepSheet date={prepDate} onDateChange={setPrepDate} onShowWaitingForDate={showWaitingForDate} />
      ) : (
        <>
          <div className="orders-controls">
            <div className="chip-row orders-filters" role="group" aria-label="Show">
              {FILTERS.map(option => (
                <button key={option.value} type="button" className="chip" aria-pressed={filter === option.value} onClick={() => choose(option.value)}>
                  {option.label}
                  {option.value === "waiting" && data ? <span className="orders-chip-count num">{data.waiting_count}</span> : null}
                </button>
              ))}
            </div>

            <div className="orders-search-bar">
              <label className="search-field orders-search-field">
                <span className="sr-only">Search order number or customer name</span>
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  maxLength={80}
                  value={searchInput}
                  placeholder="Order # or customer"
                  onChange={event => setSearchInput(event.target.value)}
                />
              </label>
              <label className="orders-date-filter">
                <span className="sr-only">Filter by delivery or meet-up day</span>
                <input
                  type="date"
                  className="field-input"
                  value={deliveryDate}
                  onChange={event => {
                    setDeliveryDate(event.target.value);
                    setPage(1);
                  }}
                />
              </label>
              {hasFilters && (
                <button type="button" className="btn-ghost orders-clear-btn" onClick={clearFilters}>
                  <X size={16} aria-hidden="true" /> Clear
                </button>
              )}
            </div>
          </div>

          {query.isPending ? (
            <div className="orders-list" aria-busy="true">
              {[0, 1, 2].map(index => <span key={index} className="skeleton orders-skeleton" aria-hidden="true" />)}
              <span className="sr-only" role="status">Loading orders</span>
            </div>
          ) : query.isError ? (
            <div role="alert" className="card-surface p-6">
              <p>Couldn't load the orders. Check the internet connection, then try again.</p>
              <button type="button" className="btn-primary mt-4" onClick={() => void query.refetch()}>Try again</button>
            </div>
          ) : data && data.results.length === 0 ? (
            <div className="orders-empty">
              <Inbox size={28} aria-hidden="true" />
              <p>
                {hasFilters
                  ? "No orders match that search or date."
                  : filter === "waiting"
                    ? "No orders waiting. New orders from the shop appear here."
                    : "Nothing here yet."}
              </p>
              {hasFilters && (
                <button type="button" className="btn-secondary" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
          ) : data ? (
            <>
              <ul className="orders-list" aria-label={`${FILTERS.find(option => option.value === filter)?.label} orders`}>
                {data.results.map(order => (
                  <li key={order.id}>
                    <Link to={`/orders/${order.id}`} className="orders-row">
                      <span className="orders-row-main">
                        <span className="orders-row-number num">{order.number}</span>
                        <span className="orders-row-name">{order.customer_name || "Customer"}</span>
                        <span className="orders-row-meta">{order.fulfilment_line}</span>
                      </span>
                      <span className="orders-row-side">
                        <span className={`status-pill is-${order.status}`}>{STATUS_LABELS[order.status]}</span>
                        <span className="num">{formatPeso(Number(order.total))}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden="true" className="orders-row-chevron" />
                    </Link>
                  </li>
                ))}
              </ul>
              {(data.previous || data.next) && (
                <nav className="orders-pages" aria-label="Pages">
                  <button type="button" className="btn-secondary" disabled={!data.previous} onClick={() => setPage(data.previous ?? 1)}>Newer</button>
                  <span className="num">Page {page}</span>
                  <button type="button" className="btn-secondary" disabled={!data.next} onClick={() => setPage(data.next ?? page)}>Older</button>
                </nav>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

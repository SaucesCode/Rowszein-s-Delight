/** "cancelled" is shown when a confirmed order's sale was cancelled in Sales. */
export type OrderStatus = "waiting" | "confirmed" | "declined" | "cancelled";

export interface OrderLine {
  product: number;
  name: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  partner: string | null;
}

export interface OrderBox {
  box_size: number;
  assortment: number | null;
  name: string;
  size: number;
  price: string;
  contents: { product: number; product_name: string; quantity: number }[];
}

export type Fulfilment = "delivery" | "meetup";

interface OrderLines {
  fulfilment: Fulfilment;
  /** "Meet-up: SM City Lucena, main entrance, Sat, Nov 21, 3:00 PM" or "Delivery: Wed, Nov 18, Lucena City". */
  fulfilment_line: string;
  meetup_place_name: string;
  meetup_place_note: string;
  meetup_time: string | null;
  number: string;
  status: OrderStatus;
  delivery_date: string;
  town_name: string;
  items: OrderLine[];
  boxes: OrderBox[];
  subtotal: string;
  /** Null means the fee is confirmed when the shop replies. */
  delivery_fee: string | null;
  total: string;
  owner_message: string;
  created_at: string;
}

/** What the customer gets right after sending. */
export interface PlacedOrder extends OrderLines {
  token: string;
}

/** The customer's status page. */
export interface PublicOrder extends OrderLines {
  customer_first_name: string;
  /** Present only when status === "confirmed" and configured by the owner. */
  payment_instructions?: string;
}

export interface OwnerOrderRow {
  id: number;
  fulfilment: Fulfilment;
  fulfilment_line: string;
  number: string;
  status: OrderStatus;
  customer_name: string;
  town_name: string;
  delivery_date: string;
  total: string;
  created_at: string;
}

export interface OwnerOrder extends OrderLines {
  id: number;
  customer_name: string;
  phone: string;
  address: string;
  note: string;
  payment_method: string;
  decided_at: string | null;
  contact_cleared_at: string | null;
  sale: { id: number; status: "recorded" | "cancelled" } | null;
}

export interface OwnerOrderList {
  results: OwnerOrderRow[];
  count: number;
  next: number | null;
  previous: number | null;
  waiting_count: number;
  /** True while new-order emails can't reach the owner. */
  email_problem: boolean;
  /** Why, in a line: "No email address set", the last sending error, or a missing server key. */
  email_problem_text: string;
}

export type OrderFilter = "waiting" | "confirmed" | "declined" | "all";

export interface PrepDonutRow {
  product: number;
  name: string;
  total_quantity: number;
  singles: number;
  in_boxes: number;
}

export interface PrepPartnerRow {
  partner: string;
  product: number;
  name: string;
  total_quantity: number;
}

export interface PrepBoxRow {
  name: string;
  size: number;
  count: number;
}

export interface PrepOrderRow {
  id: number;
  number: string;
  customer_name: string;
  fulfilment: Fulfilment;
  fulfilment_line: string;
  town_name: string;
  meetup_place_name: string;
  meetup_time: string | null;
  note: string;
  item_count: number;
  box_count: number;
  total: string;
}

export interface OrderPrepSheet {
  date: string;
  confirmed_count: number;
  waiting_count: number;
  delivery_count: number;
  meetup_count: number;
  donuts: PrepDonutRow[];
  partner_items: PrepPartnerRow[];
  boxes: PrepBoxRow[];
  orders: PrepOrderRow[];
}

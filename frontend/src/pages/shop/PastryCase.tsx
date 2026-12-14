import { memo, useId, useRef, type CSSProperties } from "react";
import { Minus } from "lucide-react";
import TreatArt from "./treats/TreatArt";
import { flavorOf } from "@/lib/flavor";
import { formatPeso } from "@/pages/dashboard/report-format";
import type { Product } from "@/types/product.types";
import { Doily, DonutName } from "./ShopIcons";
import type { Shelf } from "./shelves";
import { canGoInBox } from "./useBoxOrder";
import { useShelfColumns } from "./useShelfColumns";

interface CaseItemProps {
  product: Product;
  /** True while the customer is filling a box: tapping puts the donut in the box. */
  filling: boolean;
  inBox: number;
  /** While filling: this flavour is in the box. */
  picked: boolean;
  /** While filling: the box already has its most flavours. */
  atLimit: boolean;
  maxFlavors: number;
  order: number;
  onAdd: (product: Product, art: HTMLElement) => void;
  onRemove?: (product: Product) => void;
}

/** One donut on a plate, with its price tag hanging below the glass. Tapping adds it to the box. */
const CaseItem = memo(function CaseItem({ product, filling, inBox, picked, atLimit, maxFlavors, order, onAdd, onRemove }: CaseItemProps) {
  const descriptionId = useId();
  const flavor = flavorOf(product.name, product.category?.name);
  const extra = Number(product.box_extra ?? 0);
  const maker = product.partner ? ` by ${product.partner.name}` : "";
  const details = `${maker}${product.is_featured ? ", best seller" : ""}, ${formatPeso(Number(product.price))}`;
  const notInBox = filling && !canGoInBox(product);
  const limited = filling && !notInBox && !picked && atLimit;
  const label = notInBox
    ? `${product.name}${maker}, not in boxes. Finish your box first, then add it to your order.`
    : limited
      ? `${product.name}: this box takes up to ${maxFlavors} flavours. Take one out to swap.`
      : filling
        ? picked
          ? `Take ${product.name} out of your box. ${inBox} in it now`
          : `Pick ${product.name} for your box${extra > 0 ? `, adds ${formatPeso(extra)} each` : ""}`
        : `Add ${product.name}${details}${inBox ? `. ${inBox} in your order` : ""}`;

  return (
    <li className={`case-item${notInBox || limited ? " is-not-in-box" : ""}${filling && picked ? " is-picked" : ""}`} style={{ "--i": Math.min(order, 8) } as CSSProperties}>
      <button
        type="button"
        className="case-item-button"
        aria-label={label}
        aria-disabled={notInBox || limited || undefined}
        aria-pressed={filling && !notInBox ? picked : undefined}
        aria-describedby={product.description ? descriptionId : undefined}
        onClick={event => {
          const art = event.currentTarget.querySelector<HTMLElement>(".case-art");
          onAdd(product, art ?? event.currentTarget);
        }}
      >
        <span className="case-plate" aria-hidden="true">
          <Doily className="case-doily" />
          <span className="case-art">
            {product.image_url ? <img src={product.image_url} alt="" loading="lazy" width={96} height={96} /> : <TreatArt shape={product.shape} flavor={flavor} size={84} />}
          </span>
          {inBox > 0 && <span className="case-count num">{inBox}</span>}
        </span>
        <span className="case-glass" aria-hidden="true" />
        <span className="case-tag" aria-hidden="true">
          <span className="case-name">
            <DonutName name={product.name} bestSeller={product.is_featured} />
          </span>
          <span className="case-price num">{formatPeso(Number(product.price))}</span>
          {extra > 0 && <span className="case-extra num">+{formatPeso(extra)} in a box</span>}
          {notInBox && <span className="case-extra">Not in boxes</span>}
          {limited && <span className="case-extra">Up to {maxFlavors} flavours</span>}
          {filling && picked && <span className="case-extra">In your box</span>}
        </span>
      </button>
      {!filling && inBox > 0 && onRemove && (
        <button
          type="button"
          className="case-minus"
          aria-label={`Remove one ${product.name}`}
          onClick={() => onRemove(product)}
        >
          <Minus size={15} strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
      {product.description && (
        <p id={descriptionId} className="case-description" title={product.description}>{product.description}</p>
      )}
    </li>
  );
});

interface PastryCaseProps {
  shelves: Shelf[];
  filling: boolean;
  /** Flavours already in the box being filled. */
  picked?: number[];
  maxFlavors?: number;
  quantityOf: (productId: number) => number;
  onAdd: (product: Product, art: HTMLElement) => void;
  onRemove?: (product: Product) => void;
}

export default function PastryCase({ shelves, filling, picked = [], maxFlavors = 0, quantityOf, onAdd, onRemove }: PastryCaseProps) {
  const ref = useRef<HTMLDivElement>(null);
  const columns = useShelfColumns(ref);
  let order = 0;
  return (
    <div ref={ref} className="case-shelves" style={{ "--cols": columns } as CSSProperties}>
      {shelves.map(shelf => (
        <section key={shelf.id} className={`case-shelf${shelf.partner ? " is-partner" : ""}`} aria-labelledby={`shelf-${shelf.id}`}>
          <h2 id={`shelf-${shelf.id}`} className="case-shelf-title">{shelf.title}</h2>
          {shelf.blurb && <p className="case-shelf-blurb">{shelf.blurb}</p>}
          <ul className="case-row">
            {shelf.items.map(product => (
              <CaseItem
                key={product.id}
                product={product}
                filling={filling}
                inBox={quantityOf(product.id)}
                picked={picked.includes(product.id)}
                atLimit={picked.length >= maxFlavors}
                maxFlavors={maxFlavors}
                order={order++}
                onAdd={onAdd}
                onRemove={onRemove}
              />
            ))}
            {Array.from({ length: (columns - (shelf.items.length % columns)) % columns }, (_, index) => (
              <li key={`empty-${index}`} className="case-item is-empty" aria-hidden="true">
                <span className="case-glass" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function PastryCaseSkeleton() {
  return (
    <div className="case-shelves" aria-hidden="true">
      <div className="case-shelf">
        <span className="skeleton block h-6 w-32" />
        <ul className="case-row">
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="case-item">
              <span className="case-item-button">
                <span className="case-plate"><span className="case-art skeleton" /></span>
                <span className="case-glass" />
                <span className="case-tag">
                  <span className="skeleton block h-4 w-24" />
                  <span className="skeleton block h-4 w-12" />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

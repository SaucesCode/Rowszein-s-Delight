import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { deliveryDayLabel } from "@/lib/orderCheckout";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface MonthKey {
  year: number;
  month: number; // 0-11
}

function parseIso(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month: month - 1, day };
}

function formatIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function manilaTodayIso(now: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map(part => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function monthIndex(key: MonthKey): number {
  return key.year * 12 + key.month;
}

function shiftMonth(key: MonthKey, delta: number): MonthKey {
  const total = monthIndex(key) + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

interface CheckoutCalendarProps {
  id: string;
  label: string;
  value: string;
  allowedDates: string[];
  now: Date;
  disabled?: boolean;
  emptyPrompt: string;
  invalid?: boolean;
  describedBy?: string;
  onChange: (isoDate: string) => void;
}

/**
 * Interactive month calendar showing only valid delivery or meet-up dates as selectable.
 * Uses calendar-day ISO strings ("YYYY-MM-DD") in Asia/Manila so browser time zones never drift.
 */
export default function CheckoutCalendar({
  id,
  label,
  value,
  allowedDates,
  now,
  disabled = false,
  emptyPrompt,
  invalid = false,
  describedBy,
  onChange,
}: CheckoutCalendarProps) {
  const allowedSet = useMemo(() => new Set(allowedDates), [allowedDates]);
  const todayIso = useMemo(() => manilaTodayIso(now), [now]);

  const firstAllowed = allowedDates[0] ?? todayIso;
  const lastAllowed = allowedDates[allowedDates.length - 1] ?? firstAllowed;

  const minMonth = useMemo<MonthKey>(() => {
    const p = parseIso(firstAllowed);
    return { year: p.year, month: p.month };
  }, [firstAllowed]);

  const maxMonth = useMemo<MonthKey>(() => {
    const p = parseIso(lastAllowed);
    return { year: p.year, month: p.month };
  }, [lastAllowed]);

  const defaultMonth = useMemo<MonthKey>(() => {
    const initial = value && allowedSet.has(value) ? parseIso(value) : parseIso(firstAllowed);
    return { year: initial.year, month: initial.month };
  }, [value, allowedSet, firstAllowed]);

  const [requestedMonth, setRequestedMonth] = useState<MonthKey | null>(null);

  const viewMonth = useMemo<MonthKey>(() => {
    if (!requestedMonth) return defaultMonth;
    const idx = monthIndex(requestedMonth);
    if (idx < monthIndex(minMonth) || idx > monthIndex(maxMonth)) return defaultMonth;
    return requestedMonth;
  }, [requestedMonth, defaultMonth, minMonth, maxMonth]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewMonth.year, viewMonth.month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewMonth.year, viewMonth.month + 1, 0)).getUTCDate();
    const grid: ({ iso: string; day: number; enabled: boolean } | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) grid.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = formatIso(viewMonth.year, viewMonth.month, day);
      grid.push({ iso, day, enabled: !disabled && allowedSet.has(iso) });
    }
    return grid;
  }, [viewMonth, allowedSet, disabled]);

  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const canPrev = !disabled && monthIndex(viewMonth) > monthIndex(minMonth);
  const canNext = !disabled && monthIndex(viewMonth) < monthIndex(maxMonth);

  const primaryIso = useMemo(() => {
    if (value && cells.some(cell => cell?.iso === value && cell.enabled)) return value;
    return cells.find(cell => cell?.enabled)?.iso ?? null;
  }, [value, cells]);

  const focusDay = (iso: string) => {
    const target = parseIso(iso);
    if (target.year !== viewMonth.year || target.month !== viewMonth.month) {
      setRequestedMonth({ year: target.year, month: target.month });
      requestAnimationFrame(() => buttonRefs.current.get(iso)?.focus());
    } else {
      buttonRefs.current.get(iso)?.focus();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIso: string) => {
    const stepMap: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    const delta = stepMap[event.key];
    if (!delta) return;
    event.preventDefault();
    const idx = allowedDates.indexOf(currentIso);
    if (idx === -1) return;
    if (Math.abs(delta) === 1) {
      const nextIso = allowedDates[idx + delta];
      if (nextIso) focusDay(nextIso);
      return;
    }
    // Jump roughly a week forward/backward to the nearest allowed date in that direction.
    const { year, month, day } = parseIso(currentIso);
    const targetTime = Date.UTC(year, month, day + delta);
    const candidates = delta > 0
      ? allowedDates.slice(idx + 1)
      : [...allowedDates.slice(0, idx)].reverse();
    const match = candidates.find(candidate => {
      const p = parseIso(candidate);
      const t = Date.UTC(p.year, p.month, p.day);
      return delta > 0 ? t >= targetTime : t <= targetTime;
    }) ?? candidates[candidates.length - 1];
    if (match) focusDay(match);
  };

  if (disabled) {
    return (
      <div
        id={id}
        tabIndex={-1}
        className={`checkout-calendar is-disabled${invalid ? " is-invalid" : ""}`}
        aria-describedby={describedBy}
      >
        <p className="checkout-calendar-empty">
          <CalendarDays size={18} aria-hidden="true" />
          <span>{emptyPrompt}</span>
        </p>
      </div>
    );
  }

  return (
    <div
      className={`checkout-calendar${invalid ? " is-invalid" : ""}`}
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
    >
      <div className="checkout-calendar-top">
        <span className="checkout-calendar-picked">
          <CalendarDays size={16} aria-hidden="true" />
          {value && allowedSet.has(value) ? (
            <strong>{deliveryDayLabel(value)}</strong>
          ) : (
            <span>Pick an available day</span>
          )}
        </span>
        <div className="checkout-calendar-nav">
          <button
            type="button"
            className="checkout-calendar-nav-btn"
            disabled={!canPrev}
            onClick={() => setRequestedMonth(shiftMonth(viewMonth, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="checkout-calendar-month" aria-live="polite">
            {MONTH_NAMES[viewMonth.month]} {viewMonth.year}
          </span>
          <button
            type="button"
            className="checkout-calendar-nav-btn"
            disabled={!canNext}
            onClick={() => setRequestedMonth(shiftMonth(viewMonth, 1))}
            aria-label="Next month"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="checkout-calendar-weekdays" aria-hidden="true">
        {DAY_HEADERS.map(day => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="checkout-calendar-grid" role="grid" aria-label={`${MONTH_NAMES[viewMonth.month]} ${viewMonth.year}`}>
        {cells.map((cell, index) => {
          if (!cell) return <span key={`blank-${index}`} className="checkout-calendar-blank" aria-hidden="true" />;
          const selected = cell.iso === value;
          const isToday = cell.iso === todayIso;
          const isPrimary = cell.iso === primaryIso;
          return (
            <button
              key={cell.iso}
              ref={node => {
                if (node) buttonRefs.current.set(cell.iso, node);
                else buttonRefs.current.delete(cell.iso);
              }}
              id={isPrimary ? id : undefined}
              type="button"
              disabled={!cell.enabled}
              aria-pressed={selected}
              aria-invalid={isPrimary && invalid ? true : undefined}
              aria-label={`${deliveryDayLabel(cell.iso)}${isToday ? ", today" : ""}${selected ? ", selected" : ""}`}
              className={`checkout-calendar-day num${selected ? " is-selected" : ""}${isToday ? " is-today" : ""}`}
              onClick={() => onChange(cell.iso)}
              onKeyDown={event => handleKeyDown(event, cell.iso)}
            >
              <span>{cell.day}</span>
              {isToday && <span className="checkout-calendar-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {allowedDates.length === 0 && (
        <p className="checkout-calendar-empty">{emptyPrompt}</p>
      )}
    </div>
  );
}

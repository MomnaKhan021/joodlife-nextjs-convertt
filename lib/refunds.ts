/**
 * Partial refunds — shared maths for the refund API and the order page.
 *
 * An order can be refunded three ways:
 *   - "full"   → whatever is still unrefunded; the order is then cancelled.
 *   - "amount" → a custom amount in GBP (e.g. a goodwill refund).
 *   - "items"  → N of a line item (e.g. 1 of 2 pens). The amount is worked
 *                out on the server from the stored line prices, never sent
 *                by the browser.
 *
 * Each refund is recorded on the order in `refunds_json` (one entry per
 * refund) and the running total in `refunded_amount`. Once the running total
 * reaches the order total the order is marked refunded + cancelled, exactly
 * like a full refund.
 *
 * Pure functions only: safe to import from client components.
 */

export type RefundMode = "full" | "amount" | "items";

export type RefundItemLine = {
  /** Position of the line in the order's items_json. */
  index: number;
  title: string;
  dose?: string | null;
  quantity: number;
};

export type RefundEntry = {
  at: string; // ISO timestamp
  mode: RefundMode;
  /** GBP refunded by this entry. */
  amount: number;
  items?: RefundItemLine[];
  reason?: string | null;
  by?: string | null;
  viaStripe: boolean;
  stripeRefundId?: string | null;
};

export type OrderLine = {
  title?: unknown;
  dose?: unknown;
  price?: unknown;
  quantity?: unknown;
};

export type RefundableLine = {
  index: number;
  title: string;
  dose: string | null;
  /** Unit price after the order's discount is shared across the lines. */
  unitRefund: number;
  quantity: number;
  refundedQty: number;
  remainingQty: number;
};

/** Round to whole pence. */
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function toNum(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function parseOrderLines(v: unknown): OrderLine[] {
  let arr: unknown = v;
  if (typeof v === "string") {
    try {
      arr = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(arr) ? (arr as OrderLine[]) : [];
}

export function parseRefunds(v: unknown): RefundEntry[] {
  let arr: unknown = v;
  if (typeof v === "string") {
    try {
      arr = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (e): e is RefundEntry =>
      !!e && typeof e === "object" && Number.isFinite(Number((e as RefundEntry).amount)),
  );
}

/**
 * Share of each line's price the customer actually paid. A discount code
 * lowers the order total below the line subtotal, so refunding "1 pen" gives
 * back the discounted price of that pen, not its list price.
 */
export function paidFactor(total: number, subtotal: number): number {
  if (total > 0 && subtotal > 0 && total < subtotal) return total / subtotal;
  return 1;
}

/** Each order line with how many are left to refund and at what price. */
export function refundableLines(
  itemsJson: unknown,
  totalAmount: unknown,
  refundsJson: unknown,
): RefundableLine[] {
  const lines = parseOrderLines(itemsJson);
  const subtotal = lines.reduce(
    (a, l) => a + toNum(l.price) * Math.max(1, Math.floor(toNum(l.quantity) || 1)),
    0,
  );
  const factor = paidFactor(toNum(totalAmount), subtotal);

  const refunded = new Map<number, number>();
  for (const r of parseRefunds(refundsJson)) {
    for (const it of r.items ?? []) {
      refunded.set(it.index, (refunded.get(it.index) ?? 0) + Math.max(0, Math.floor(toNum(it.quantity))));
    }
  }

  return lines.map((l, index) => {
    const quantity = Math.max(1, Math.floor(toNum(l.quantity) || 1));
    const refundedQty = Math.min(quantity, refunded.get(index) ?? 0);
    return {
      index,
      title: String(l.title ?? "Item"),
      dose: l.dose ? String(l.dose) : null,
      unitRefund: round2(toNum(l.price) * factor),
      quantity,
      refundedQty,
      remainingQty: quantity - refundedQty,
    };
  });
}

/** Amount still refundable on the order (never negative). */
export function remainingRefundable(totalAmount: unknown, refundedAmount: unknown): number {
  return Math.max(0, round2(toNum(totalAmount) - toNum(refundedAmount)));
}

export type ItemPick = { index: number; quantity: number };

/**
 * Validate an items refund against the order and price it.
 * Returns the lines being refunded and their total, or an error message.
 */
export function priceItemPicks(
  lines: RefundableLine[],
  picks: ItemPick[],
): { ok: true; amount: number; items: RefundItemLine[] } | { ok: false; error: string } {
  const chosen = picks.filter((p) => Number(p.quantity) > 0);
  if (!chosen.length) return { ok: false, error: "Pick at least one item to refund." };

  const seen = new Set<number>();
  const items: RefundItemLine[] = [];
  let amount = 0;
  for (const p of chosen) {
    const index = Number(p.index);
    const qty = Number(p.quantity);
    const line = lines.find((l) => l.index === index);
    if (!line || seen.has(index)) return { ok: false, error: "Unknown item in refund." };
    seen.add(index);
    if (!Number.isInteger(qty) || qty < 1 || qty > line.remainingQty) {
      return {
        ok: false,
        error: `${line.title}: you can refund at most ${line.remainingQty}.`,
      };
    }
    if (line.unitRefund <= 0) {
      return {
        ok: false,
        error: `${line.title} has no price on the order — refund a custom amount instead.`,
      };
    }
    amount += line.unitRefund * qty;
    items.push({ index, title: line.title, dose: line.dose, quantity: qty });
  }
  return { ok: true, amount: round2(amount), items };
}

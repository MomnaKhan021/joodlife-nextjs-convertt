"use client";

import { useEffect, useMemo, useState } from "react";

import {
  priceItemPicks,
  refundableLines,
  remainingRefundable,
  round2,
  type RefundEntry,
} from "@/lib/refunds";

/**
 * Refund dialog on the admin order page. Three ways to refund:
 *   - Items:         pick how many of each line to refund (e.g. 1 of 2 pens)
 *   - Custom amount: any amount up to what is left
 *   - Full:          everything left, and the order is cancelled
 *
 * The amount shown for an items refund is a preview only — the server prices
 * it again from the stored order (lib/refunds.ts) before refunding.
 */

export type RefundResult = {
  refunded: boolean;
  partial: boolean;
  amount: number;
  refundedAmount: number;
  viaStripe: boolean;
  entry: RefundEntry;
};

type Tab = "items" | "amount" | "full";

const gbp = (n: number) =>
  n.toLocaleString("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2 });

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function RefundDialog({
  orderId,
  orderNumber,
  itemsJson,
  totalAmount,
  refundedAmount,
  refundsJson,
  onClose,
  onRefunded,
}: {
  orderId: number;
  orderNumber: string;
  itemsJson: unknown;
  totalAmount: number;
  refundedAmount: number;
  refundsJson: unknown;
  onClose: () => void;
  onRefunded: (r: RefundResult) => void;
}) {
  const lines = useMemo(
    () => refundableLines(itemsJson, totalAmount, refundsJson),
    [itemsJson, totalAmount, refundsJson],
  );
  const remaining = remainingRefundable(totalAmount, refundedAmount);
  const itemsAvailable = lines.some((l) => l.remainingQty > 0 && l.unitRefund > 0);

  const [tab, setTab] = useState<Tab>(itemsAvailable ? "items" : "amount");
  const [qty, setQty] = useState<Record<number, number>>({});
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per dialog: a double click or retry can't refund twice at Stripe.
  const [idempotencyKey] = useState(newKey);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const picks = Object.entries(qty)
    .map(([index, quantity]) => ({ index: Number(index), quantity }))
    .filter((p) => p.quantity > 0);
  const itemsPreview = picks.length ? priceItemPicks(lines, picks) : null;

  const amountNum = parseFloat(amountText);
  let amount = 0;
  let problem: string | null = null;
  if (tab === "items") {
    if (!itemsPreview) problem = "Pick how many of each item to refund.";
    else if (!itemsPreview.ok) problem = itemsPreview.error;
    else amount = Math.min(itemsPreview.amount, remaining);
  } else if (tab === "amount") {
    if (!amountText.trim()) problem = "Enter an amount.";
    else if (!Number.isFinite(amountNum) || amountNum <= 0) problem = "Enter an amount above £0.";
    else if (!/^\d+(\.\d{1,2})?$/.test(amountText.trim())) problem = "Use pounds and pence, e.g. 80 or 79.99.";
    else if (amountNum > remaining + 0.005) problem = `At most ${gbp(remaining)} can be refunded.`;
    else amount = round2(amountNum);
  } else {
    amount = remaining;
  }
  const cancelsOrder = tab === "full" || (amount > 0 && amount >= remaining - 0.005);

  async function submit() {
    if (busy || problem) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-tools/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orderId,
          mode: tab,
          ...(tab === "amount" ? { amount: round2(amountNum) } : {}),
          ...(tab === "items" ? { items: picks } : {}),
          reason: reason.trim() || undefined,
          idempotencyKey,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j?.error ?? `Refund failed (HTTP ${res.status})`);
      onRefunded(j as RefundResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const tabBtn = (t: Tab, label: string, disabled = false) => (
    <button
      type="button"
      key={t}
      disabled={disabled || busy}
      onClick={() => {
        setTab(t);
        setError(null);
      }}
      className={`flex-1 rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        tab === t ? "bg-white text-[#142e2a] shadow-[0_1px_2px_rgba(0,0,0,0.12)]" : "text-[#616161] hover:text-[#142e2a]"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-title"
        className="w-full max-w-[520px] overflow-hidden rounded-[16px] bg-white font-ui text-[#142e2a] shadow-[0_24px_60px_rgba(0,0,0,0.25)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e1e3e5] px-5 py-4">
          <div>
            <h2 id="refund-title" className="text-[16px] font-semibold">
              Refund {orderNumber}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#616161]">
              {gbp(remaining)} left to refund
              {refundedAmount > 0 ? ` · ${gbp(refundedAmount)} already refunded` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-[8px] text-[18px] leading-none text-[#616161] hover:bg-[#f7f7f7]"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4">
          <div className="flex gap-1 rounded-[10px] bg-[#f1f2f0] p-1">
            {tabBtn("items", "Items", !itemsAvailable)}
            {tabBtn("amount", "Custom amount")}
            {tabBtn("full", "Full refund")}
          </div>

          {tab === "items" ? (
            <div className="mt-4 flex flex-col gap-2">
              {lines.map((l) => {
                const value = qty[l.index] ?? 0;
                const off = l.remainingQty <= 0 || l.unitRefund <= 0;
                const set = (n: number) =>
                  setQty((q) => ({ ...q, [l.index]: Math.max(0, Math.min(l.remainingQty, n)) }));
                return (
                  <div
                    key={l.index}
                    className={`flex items-center gap-3 rounded-[10px] border border-[#e1e3e5] px-3 py-2.5 ${off ? "opacity-50" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{l.title}</p>
                      <p className="text-[12px] text-[#616161]">
                        {l.dose ? `${l.dose} · ` : ""}
                        {l.unitRefund > 0 ? `${gbp(l.unitRefund)} each` : "No price on order"}
                        {l.refundedQty > 0 ? ` · ${l.refundedQty} of ${l.quantity} already refunded` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => set(value - 1)}
                        disabled={off || busy || value <= 0}
                        aria-label={`One fewer ${l.title}`}
                        className="grid h-7 w-7 place-items-center rounded-[7px] border border-[#babfc3] text-[15px] disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-[52px] text-center text-[13px] tabular-nums">
                        {value} / {l.remainingQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => set(value + 1)}
                        disabled={off || busy || value >= l.remainingQty}
                        aria-label={`One more ${l.title}`}
                        className="grid h-7 w-7 place-items-center rounded-[7px] border border-[#babfc3] text-[15px] disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              {lines.some((l) => l.unitRefund > 0) && totalAmount > 0 ? (
                <p className="text-[12px] text-[#616161]">
                  Item prices include the order&rsquo;s discount, so the customer gets back what they paid for each item.
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === "amount" ? (
            <div className="mt-4">
              <label htmlFor="refund-amount" className="text-[13px] font-medium">
                Amount to refund
              </label>
              <div className="mt-1.5 flex items-center rounded-[8px] border border-[#babfc3] px-3 focus-within:border-[#142e2a]">
                <span className="text-[14px] text-[#616161]">£</span>
                <input
                  id="refund-amount"
                  inputMode="decimal"
                  autoFocus
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder="0.00"
                  disabled={busy}
                  className="w-full bg-transparent px-1.5 py-2 text-[14px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setAmountText(remaining.toFixed(2))}
                  disabled={busy}
                  className="shrink-0 text-[12px] font-medium text-[#142e2a] underline"
                >
                  Max {gbp(remaining)}
                </button>
              </div>
            </div>
          ) : null}

          {tab === "full" ? (
            <p className="mt-4 rounded-[10px] border border-[#f3d3cf] bg-[#fff6f5] px-3 py-2.5 text-[13px] text-[#8e1f0b]">
              Refunds the remaining {gbp(remaining)} and cancels the order.
            </p>
          ) : null}

          <label htmlFor="refund-reason" className="mt-4 block text-[13px] font-medium">
            Reason <span className="font-normal text-[#8a8a8a]">(optional, staff only)</span>
          </label>
          <input
            id="refund-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value.slice(0, 300))}
            placeholder="e.g. Customer only needs one pen"
            disabled={busy}
            className="mt-1.5 w-full rounded-[8px] border border-[#babfc3] px-3 py-2 text-[13px] outline-none focus:border-[#142e2a]"
          />

          {tab !== "full" && cancelsOrder && !problem ? (
            <p className="mt-3 text-[12px] text-[#8e1f0b]">
              This refunds everything left on the order, so the order will be cancelled.
            </p>
          ) : null}
          {error ? (
            <p className="mt-3 rounded-[8px] bg-[#fff1f0] px-3 py-2 text-[13px] text-[#b42318]">{error}</p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#e1e3e5] bg-[#fafbf8] px-5 py-3">
          <p className="text-[12px] text-[#616161]">
            {problem && tab !== "full" ? problem : "The customer is emailed. This can't be undone."}
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex h-[34px] items-center rounded-[9px] border border-[#d3dabe] bg-white px-4 text-[13px] font-semibold disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy || !!problem || (tab === "full" ? false : amount <= 0)}
              className="inline-flex h-[34px] items-center rounded-[9px] bg-[#b42318] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#912018] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Refunding…" : `Refund ${gbp(amount)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

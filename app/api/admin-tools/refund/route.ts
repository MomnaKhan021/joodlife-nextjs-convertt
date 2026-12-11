/**
 * Admin refund — POST /api/admin-tools/refund
 *
 *   { orderId }                                    → full refund (as before)
 *   { orderId, mode: "full" }                      → refund whatever is left
 *   { orderId, mode: "amount", amount: 12.5 }      → custom amount (GBP)
 *   { orderId, mode: "items", items: [{ index, quantity }] }
 *                                                  → N of a line item
 *   optional: reason (shown to the team), idempotencyKey (one per dialog)
 *
 * Admin-only. Refunds against the order's stored PaymentIntent in Stripe.
 *
 * A partial refund keeps the order active and adds to `refunded_amount` /
 * `refunds_json`. Once everything has been refunded the order is marked
 * payment_status=refunded / status=cancelled, exactly like a full refund.
 *
 * The browser never sets the price of an items refund: it is worked out here
 * from the stored line prices (lib/refunds.ts). A custom amount can never
 * exceed what is still unrefunded on the order.
 */
import { NextResponse, after, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { sendOrderCancelledEmail, sendOrderPartialRefundEmail } from "@/lib/account-email";
import { getPayloadInstance } from "@/lib/payload";
import {
  priceItemPicks,
  refundableLines,
  remainingRefundable,
  round2,
  type ItemPick,
  type RefundEntry,
  type RefundItemLine,
  type RefundMode,
} from "@/lib/refunds";
import { isStripeConfigured, stripeRest, toMinorUnits } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DrizzleLike = { execute: (q: unknown) => Promise<unknown> };
type SqlRaw = { raw: (s: string) => unknown };

async function getDrizzle(): Promise<{ drizzle: DrizzleLike; sql: SqlRaw }> {
  const payload = await getPayloadInstance();
  const drizzle = (
    payload.db as unknown as {
      drizzle?: { execute?: (q: unknown) => Promise<unknown> };
    }
  ).drizzle;
  if (!drizzle?.execute) throw new Error("payload.db.drizzle.execute unavailable");
  const { sql } = (await import("drizzle-orm")) as { sql: SqlRaw };
  return { drizzle: drizzle as DrizzleLike, sql };
}

function rows<T>(r: unknown): T[] {
  if (Array.isArray(r)) return r as T[];
  if (r && typeof r === "object" && "rows" in r) {
    const x = (r as { rows?: T[] }).rows;
    return Array.isArray(x) ? x : [];
  }
  return [];
}
const esc = (s: string) => "'" + s.replace(/'/g, "''") + "'";
const bad = (error: string, status = 400) =>
  NextResponse.json({ ok: false, error }, { status });

/** A penny of slack for floating-point comparisons in GBP. */
const EPS = 0.005;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return bad("Admin role required", 403);
  }

  let body: {
    orderId?: number | string;
    mode?: string;
    amount?: number | string;
    items?: ItemPick[];
    reason?: string;
    idempotencyKey?: string;
  };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid JSON");
  }
  const orderId = Number(body.orderId);
  if (!Number.isFinite(orderId) || orderId <= 0) {
    return bad("Invalid orderId");
  }
  const mode: RefundMode =
    body.mode === "amount" || body.mode === "items" ? body.mode : "full";
  const reason = String(body.reason ?? "").trim().slice(0, 300) || null;
  const clientKey = String(body.idempotencyKey ?? "");
  const idemKey = /^[A-Za-z0-9-]{8,80}$/.test(clientKey)
    ? `refund-${orderId}-${clientKey}`
    : undefined;

  let drizzle: DrizzleLike;
  let sql: SqlRaw;
  try {
    ({ drizzle, sql } = await getDrizzle());
  } catch (e) {
    return NextResponse.json({ ok: false, error: "DB unavailable", detail: String(e) }, { status: 500 });
  }

  const select = () =>
    drizzle.execute(
      sql.raw(
        `SELECT id, order_number, customer_name, customer_email, items_json,
                stripe_payment_intent_id, payment_status, payment_method, total_amount,
                refunded_amount, refunds_json
         FROM "orders" WHERE id = ${orderId} LIMIT 1`,
      ),
    );
  let res: unknown;
  try {
    res = await select();
  } catch {
    // The refund columns are normally added at boot by ensureFullSchema. If
    // this instance hasn't run that yet, add them now (only then — ALTER
    // briefly locks the table) and read again.
    try {
      await drizzle.execute(
        sql.raw(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS refunded_amount numeric DEFAULT 0`),
      );
      await drizzle.execute(sql.raw(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS refunds_json jsonb`));
      res = await select();
    } catch (e) {
      return NextResponse.json({ ok: false, error: "Could not read the order", detail: String(e) }, { status: 500 });
    }
  }
  const order = rows<Record<string, unknown>>(res)[0];
  if (!order) {
    return bad("Order not found", 404);
  }
  if (order.payment_status === "refunded") {
    return bad("Order is already refunded", 409);
  }

  const total = round2(Number(order.total_amount ?? 0) || 0);
  const prevRefunded = round2(Number(order.refunded_amount ?? 0) || 0);
  const remaining = remainingRefundable(total, prevRefunded);
  const viaStripe = !(order.payment_method === "test" || !order.stripe_payment_intent_id);

  // ── Work out how much this refund is for ──────────────────────────────
  let amount = remaining;
  let items: RefundItemLine[] | undefined;
  if (mode === "amount") {
    const raw = typeof body.amount === "string" ? parseFloat(body.amount) : Number(body.amount);
    if (!Number.isFinite(raw) || raw <= 0) return bad("Enter an amount above £0.");
    if (Math.abs(raw * 100 - Math.round(raw * 100)) > 1e-6) {
      return bad("Amounts can only go to the penny (2 decimal places).");
    }
    amount = round2(raw);
    if (amount > remaining + EPS) {
      return bad(`You can refund at most £${remaining.toFixed(2)} on this order.`);
    }
  } else if (mode === "items") {
    if (!Array.isArray(body.items)) return bad("Pick at least one item to refund.");
    const lines = refundableLines(order.items_json, total, order.refunds_json);
    const priced = priceItemPicks(lines, body.items);
    if (!priced.ok) return bad(priced.error);
    items = priced.items;
    // Rounding of discounted line prices can land a penny over what is left.
    amount = Math.min(priced.amount, remaining);
  }
  if (mode !== "full" && amount <= 0) {
    return bad("Nothing left to refund on this order.");
  }
  if (mode === "full" && remaining <= 0 && prevRefunded > 0) {
    return bad("Nothing left to refund on this order.");
  }

  // A partial refund that uses up everything left is a full refund.
  const fullyRefunded = mode === "full" || amount >= remaining - EPS;

  if (viaStripe) {
    if (!isStripeConfigured()) {
      return bad("Stripe is not configured.", 503);
    }
    if (order.payment_status !== "paid") {
      return bad(`Order is not paid (status: ${order.payment_status}) — nothing to refund.`);
    }
  }

  // ── Refund at Stripe ──────────────────────────────────────────────────
  let stripeRefundId: string | null = null;
  if (viaStripe) {
    try {
      const refund = await stripeRest<{ id: string; status: string }>(
        "refunds",
        {
          payment_intent: String(order.stripe_payment_intent_id),
          // No amount on a full refund: Stripe then refunds whatever is left
          // on the payment, even if that differs from our stored total.
          amount: mode === "full" ? undefined : toMinorUnits(amount),
          "metadata[order_id]": String(orderId),
          "metadata[order_number]": String(order.order_number ?? ""),
          "metadata[refund_mode]": mode,
        },
        { idempotencyKey: idemKey },
      );
      stripeRefundId = refund.id;
    } catch (err) {
      return bad(err instanceof Error ? err.message : "Stripe refund failed", 502);
    }
  }

  // ── Record it on the order ────────────────────────────────────────────
  const actor = String((user as { email?: string }).email ?? "").trim() || null;
  const entry: RefundEntry = {
    at: new Date().toISOString(),
    mode,
    amount: round2(amount),
    ...(items ? { items } : {}),
    reason,
    by: actor,
    viaStripe,
    stripeRefundId,
  };
  const newRefunded = fullyRefunded ? Math.max(total, prevRefunded) : round2(prevRefunded + amount);
  try {
    await drizzle.execute(
      sql.raw(
        `UPDATE "orders"
         SET refunded_amount = GREATEST(COALESCE(refunded_amount, 0), ${newRefunded}),
             refunds_json = COALESCE(refunds_json, '[]'::jsonb) || ${esc(JSON.stringify([entry]))}::jsonb,
             ${fullyRefunded ? "payment_status = 'refunded', status = 'cancelled'," : ""}
             updated_at = now()
         WHERE id = ${orderId}`,
      ),
    );
  } catch (e) {
    // The money has already gone back at Stripe — say so rather than
    // inviting a second click.
    console.error("[refund] refunded at Stripe but could not record it", e);
    return NextResponse.json(
      {
        ok: false,
        error: `Refunded £${amount.toFixed(2)} at Stripe${stripeRefundId ? ` (${stripeRefundId})` : ""}, but the order could not be updated. Do not refund again — add a note to the order.`,
      },
      { status: 500 },
    );
  }

  // ── Tell the customer and the team (after the response) ───────────────
  const orderNumber = String(order.order_number ?? `#${orderId}`);
  after(async () => {
    try {
      const payload = await getPayloadInstance();
      if (fullyRefunded) {
        await sendOrderCancelledEmail(payload, {
          email: order.customer_email as string | null,
          name: order.customer_name as string | null,
          orderNumber,
          orderId,
          // What this refund gave back (the rest, if earlier partials ran).
          total: prevRefunded > 0 ? amount : total,
          refunded: true,
          viaStripe,
          items: Array.isArray(order.items_json)
            ? (order.items_json as Array<{ title?: unknown; dose?: unknown; quantity?: unknown }>)
            : null,
          actor,
        });
      } else {
        await sendOrderPartialRefundEmail(payload, {
          email: order.customer_email as string | null,
          name: order.customer_name as string | null,
          orderNumber,
          orderId,
          amount,
          refundedSoFar: newRefunded,
          orderTotal: total,
          items: items ?? null,
          reason,
          actor,
        });
      }
    } catch (e) {
      console.error("[refund] refund emails failed", e);
    }
  });

  return NextResponse.json({
    ok: true,
    refunded: fullyRefunded,
    partial: !fullyRefunded,
    amount: round2(amount),
    refundedAmount: newRefunded,
    remaining: remainingRefundable(total, newRefunded),
    viaStripe,
    refundId: stripeRefundId,
    entry,
  });
}

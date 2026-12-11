/**
 * Account-creation ("welcome") email.
 *
 * Sent once, when a customer account is first created. Delivery goes through
 * whatever email adapter is configured on the Payload instance
 * (see `resolveEmailAdapter` in payload.config.ts) — real SMTP in production,
 * the console adapter (logs only) in dev when SMTP env vars are absent.
 *
 * Called fire-and-forget from the Users `afterChange` hook, mirroring the
 * HubSpot sync: a mail failure must never break account creation itself.
 */
import type { Payload } from "payload";
import { isOptedOutOfBasketReminders } from "@/lib/emailOptOuts";

/** HubSpot meeting scheduler the "Book consultation" CTA links to. */
const BOOKING_URL = "https://meetings-eu1.hubspot.com/jood-life";

function siteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SERVER_URL ||
    process.env.PAYLOAD_PUBLIC_SERVER_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://joodlife.com");
  return raw.replace(/\/$/, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const BRAND = "#142e2a";

/* ------------------------------------------------------------------ */
/* Shared pieces for the PHASE-1 Figma emails                          */
/* ------------------------------------------------------------------ */

/** Brand font stacks used across the Figma email set. */
export const EMAIL_FONTS = {
  GIL: `'Gilroy',Helvetica,Arial,sans-serif`,
  SER: `'Clearface',Georgia,'Times New Roman',serif`,
  SANS: `'Outfit',Helvetica,Arial,sans-serif`,
} as const;

/** @font-face block plus the shared responsive rules for the Figma emails. */
export function emailFontCss(url: string): string {
  return `
    @font-face{font-family:'Gilroy';font-weight:500;font-style:normal;font-display:swap;src:url('${url}/fonts/Gilroy-Medium.woff2') format('woff2')}
    @font-face{font-family:'Gilroy';font-weight:700;font-style:normal;font-display:swap;src:url('${url}/fonts/Gilroy-Bold.woff2') format('woff2')}
    @font-face{font-family:'Clearface';font-weight:400;font-style:italic;font-display:swap;src:url('${url}/fonts/ClearfaceRegularItalic.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:400;font-display:swap;src:url('${url}/fonts/Outfit-Regular.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:500;font-display:swap;src:url('${url}/fonts/Outfit-Medium.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:600;font-display:swap;src:url('${url}/fonts/Outfit-SemiBold.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:700;font-display:swap;src:url('${url}/fonts/Outfit-Bold.woff2') format('woff2')}
    *{letter-spacing:0 !important}
    @media only screen and (max-width:620px){
      table.em-wrap,table.em-card,table.stack{width:100% !important;min-width:0 !important;max-width:100% !important}
      td.stack{display:block !important;width:100% !important;box-sizing:border-box !important}
      td.card-copy{display:block !important;width:100% !important;box-sizing:border-box !important;padding:22px 20px 24px !important}
      td.card-art{display:block !important;width:100% !important;box-sizing:border-box !important;text-align:center !important;padding:0 !important}
      td.card-art img{width:100% !important;max-width:260px !important;height:auto !important}
      td.btn{display:block !important;width:100% !important;box-sizing:border-box !important;margin:0 0 10px !important}
      td.gap{display:none !important;height:0 !important;line-height:0 !important;font-size:0 !important}
      td.f-links{display:block !important;width:100% !important;text-align:center !important;padding:0 0 14px !important}
      td.f-logo{display:block !important;width:100% !important;text-align:center !important}
      .f-badges{text-align:center !important}
      .f-badges img{max-width:100% !important;height:auto !important}
    }
  `;
}

/**
 * The Figma pharmacy footer, shared by every branded email so the set can't
 * drift apart. Designed once against the file; callers just drop it in.
 */
export function emailFooterHtml(url: string): string {
  const { SANS } = EMAIL_FONTS;
  const img = `${url}/assets/email`;
  const year = new Date().getFullYear();
  return `<tr><td style="background:${BRAND};padding:40px 28px 20px">
        <p style="margin:0 0 10px;font-family:${SANS};font-size:16px;line-height:20px;color:#fcfbf8;text-align:center">
          <span style="font-weight:500">Questions?</span> <a href="${url}/support" style="font-weight:400;color:#fcfbf8;text-decoration:none">Talk to our team</a>
        </p>
        <p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:20px;color:#fcfbf8;text-align:center">
          <span style="font-weight:400">Email us at</span> <a href="mailto:hello@joodlife.com" style="font-weight:700;color:#fcfbf8;text-decoration:none">hello@joodlife.com</a>
        </p>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <table role="presentation" width="544" cellpadding="0" cellspacing="0" class="stack" style="width:544px;max-width:100%">
          <tr>
            <td class="f-links" valign="middle" style="padding:20px 0 0;font-family:${SANS};font-size:16px;font-weight:400;line-height:26px">
              <a href="${url}/shop" style="color:#fcfbf8;text-decoration:none">Treatments</a><br/>
              <a href="${url}/policies/privacy" style="color:#fcfbf8;text-decoration:none">Privacy Policy</a>
            </td>
            <td class="f-logo" valign="middle" align="right" style="padding:20px 0 0">
              <img src="${img}/jood-logo.png" alt="JOOD" width="218" height="61" style="width:218px;max-width:100%;height:auto;display:inline-block;border:0"/>
            </td>
          </tr>
        </table>
        <div class="f-badges" style="margin:8px 0 14px;text-align:right;font-size:0;line-height:0">
          <img src="${img}/badges-row.png" alt="LegitScript Certified &middot; Registered Pharmacy 9012990 &middot; Apple Pay &middot; Google Pay &middot; Stripe" width="241" height="61" style="width:241px;max-width:100%;height:auto;display:inline-block;border:0"/>
        </div>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <p style="margin:26px 0 0;font-family:${SANS};font-size:14px;font-weight:400;line-height:18px;color:#ffffff;text-align:center">
          &copy; ${year} Jood. All rights reserved. Superintendent Pharmacist: Zahhaad Khalil (2228969)
          Powered by Jood Pharmacy, a GPhC-registered pharmacy (9012990) operating under Jood Ltd.
          Clinical, consultation and prescribing services are provided by UK-registered prescribers.
          All medicines are dispensed and delivered in accordance with GPhC and MHRA guidance.
          All Pharmacy operations are temporarily taking place at Weaverham Pharmacy (1029683).
        </p>
      </td></tr>`;
}


/**
 * Shared branded email shell. Every outbound email is wrapped in this so they
 * all carry the Jood logo, typography, colours and pharmacy footer — one
 * consistent, trustworthy look instead of the plain, scam-looking messages.
 */
export function emailShell(
  inner: string,
  opts?: { preheader?: string; baseUrl?: string },
): string {
  const url = (opts?.baseUrl || siteUrl()).replace(/\/$/, "");
  const logo = `${url}/assets/figma/footer-logo-2.png`;
  const year = new Date().getFullYear();
  const preheader = opts?.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(
        opts.preheader,
      )}</div>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="color-scheme" content="light only" /></head>
<body style="margin:0;padding:0;background:#eef1e9;-webkit-font-smoothing:antialiased">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1e9;padding:24px 0">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="em-wrap" style="width:600px;max-width:96%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
      <tr><td style="background:${BRAND};padding:22px 32px">
        <img src="${logo}" alt="JoodLife" height="34" style="height:34px;width:auto;display:block;border:0" />
      </td></tr>
      <tr><td style="padding:32px;color:${BRAND}">
        ${inner}
      </td></tr>
      <tr><td style="background:${BRAND};padding:22px 32px">
        <p style="margin:0 0 6px;font-size:13px;line-height:19px;color:#ffffff;font-weight:600">JoodLife — clinically guided care, delivered discreetly.</p>
        <p style="margin:0 0 8px;font-size:12px;line-height:18px;color:rgba(255,255,255,.72)">
          <a href="${url}" style="color:#d3dabe;text-decoration:none">${escapeHtml(url.replace(/^https?:\/\//, ""))}</a>
          &nbsp;·&nbsp; Questions? Just reply to this email.
        </p>
        <p style="margin:0;font-size:11px;line-height:16px;color:rgba(255,255,255,.55)">
          © ${year} Jood Pharmacy, a GPhC-registered pharmacy (9012990). Medicines are dispensed and delivered in accordance with GPhC and MHRA guidance.
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

/** A brand CTA button (dark-green pill). */
function btn(href: string, label: string): string {
  return `<p style="margin:0 0 8px"><a href="${href}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:10px;font-size:14px;font-weight:600">${label}</a></p>`;
}

/**
 * "Please book your video consultation" reminder — sent from the Clinical
 * Queue for patients who submitted but haven't booked their call yet. Uses the
 * same HubSpot scheduler CTA as the order emails. Delivery goes through the
 * configured adapter (real SMTP in prod, console in dev).
 */
export async function sendConsultationReminderEmail(
  payload: Payload,
  opts: { email: string; name?: string | null },
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";

  const html = emailShell(
    `<h1 style="font-size:22px;margin:0 0 12px;color:#142e2a">Book your consultation, ${escapeHtml(firstName)}</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 20px;color:#142e2a">
       We've received your questionnaire, but we still need a short video
       consultation with our clinician before your treatment can be approved and
       dispatched. It only takes a few minutes.
     </p>
     ${btn(BOOKING_URL, "Book my consultation")}`,
    { preheader: "Book your video consultation to continue" },
  );

  const text = `Hi ${firstName},

We've received your questionnaire, but we still need a short video consultation before your treatment can be approved and dispatched.

Book your consultation: ${BOOKING_URL}

From the team at ${url}.`;

  await payload.sendEmail({
    to: opts.email,
    subject: "Book your JoodLife video consultation",
    html,
    text,
  });
}

/**
 * Two-factor login code — the "email code" alternative to an authenticator
 * app. Sent to an admin's own address; valid for a few minutes.
 */
export async function sendTwoFactorCodeEmail(
  payload: Payload,
  opts: { email: string; code: string; name?: string | null },
): Promise<void> {
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const html = emailShell(
    `<h1 style="font-size:20px;margin:0 0 12px;color:#142e2a">Your JoodLife admin code</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">
       Hi ${escapeHtml(firstName)}, use this code to finish signing in to the admin portal. It expires in 5 minutes.
     </p>
     <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:0 0 16px;color:#142e2a">${escapeHtml(opts.code)}</p>
     <p style="font-size:13px;line-height:20px;color:#142e2a;opacity:.7;margin:0">
       If you didn't try to sign in, someone may have your password — change it as soon as you can.
     </p>`,
    { preheader: "Your admin sign-in code" },
  );
  const text = `Your JoodLife admin sign-in code is ${opts.code}. It expires in 5 minutes. If you didn't request it, change your password.`;
  await payload.sendEmail({
    to: opts.email,
    subject: `${opts.code} is your JoodLife admin code`,
    html,
    text,
  });
}

/**
 * "You have a new message" when the clinical team replies in the portal.
 * Deliberately says nothing about the treatment or what was written.
 */
export async function sendPortalMessageNoticeEmail(
  payload: Payload,
  opts: { email: string; name?: string | null },
): Promise<void> {
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  // The new portal is at /new_profile while it is being tested.
  const url = `${siteUrl()}/new_profile`;
  const html = emailShell(
    `<h1 style="font-size:20px;margin:0 0 12px;color:#142e2a">You have a new message</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">
       Hi ${escapeHtml(firstName)}, our clinical team has replied to you. Log in to your Jood portal to read it.
     </p>
     <p style="margin:0 0 16px"><a href="${url}" style="display:inline-block;background:#142e2a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Open my portal</a></p>`,
    { preheader: "You have a new message in your Jood portal" },
  );
  await payload.sendEmail({
    to: opts.email,
    subject: "You have a new message from Jood",
    html,
    text: `Hi ${firstName}, our clinical team has replied to you. Log in to your Jood portal to read it: ${url}`,
  });
}

/**
 * Tells the clinical team a patient is waiting in the portal inbox. Sent to
 * PORTAL_NOTIFY_EMAIL, else ORDER_NOTIFY_EMAIL / SEED_ADMIN_EMAIL /
 * hello@joodlife.com (the same fallbacks as the order notification). Only the
 * patient's name and the kind of alert — what they wrote stays in admin-tools.
 */
export async function sendPortalStaffAlertEmail(
  payload: Payload,
  opts: { kind: "message" | "checkin" | "severe"; patientName: string; service: string },
): Promise<void> {
  const to = (
    process.env.PORTAL_NOTIFY_EMAIL ||
    process.env.ORDER_NOTIFY_EMAIL ||
    process.env.SEED_ADMIN_EMAIL ||
    "hello@joodlife.com"
  ).trim();
  if (!to) return;
  const inbox = `${siteUrl()}/admin-tools/patient-messages`;
  const who = escapeHtml(opts.patientName || "A patient");
  const subject =
    opts.kind === "severe"
      ? `URGENT: severe symptoms reported by ${opts.patientName || "a patient"}`
      : opts.kind === "checkin"
        ? `New weekly check-in from ${opts.patientName || "a patient"}`
        : `New patient message (${opts.service}) from ${opts.patientName || "a patient"}`;
  const lead =
    opts.kind === "severe"
      ? `<p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#b42318;font-weight:700">${who} reported severe symptoms in their weekly check-in. The portal has told them to stop treatment and call 111. Please contact them today.</p>`
      : opts.kind === "checkin"
        ? `<p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">${who} sent their weekly check-in with a question for the prescriber.</p>`
        : `<p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">${who} sent a message about ${escapeHtml(opts.service.toLowerCase())}. Patients are told we reply within one working day.</p>`;
  const html = emailShell(
    `<h1 style="font-size:20px;margin:0 0 12px;color:#142e2a">${escapeHtml(subject)}</h1>${lead}
     <p style="margin:0"><a href="${inbox}" style="display:inline-block;background:#142e2a;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Open Patient messages</a></p>`,
    { preheader: subject },
  );
  await payload.sendEmail({ to, subject, html, text: `${subject}. Open Patient messages: ${inbox}` });
}

/** The second step of a patient's portal login (app/api/portal/login). */
export async function sendPortalLoginCodeEmail(
  payload: Payload,
  opts: { email: string; code: string; name?: string | null },
): Promise<void> {
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const html = emailShell(
    `<h1 style="font-size:20px;margin:0 0 12px;color:#142e2a">Your Jood login code</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">
       Hi ${escapeHtml(firstName)}, enter this code to finish logging in to your Jood portal. It expires in 10 minutes.
     </p>
     <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:0 0 16px;color:#142e2a">${escapeHtml(opts.code)}</p>
     <p style="font-size:13px;line-height:20px;color:#142e2a;opacity:.7;margin:0">
       If you didn't try to log in, someone may have your password. Please change it as soon as you can.
     </p>`,
    { preheader: "Your Jood login code" },
  );
  const text = `Your Jood login code is ${opts.code}. It expires in 10 minutes. If you didn't try to log in, please change your password.`;
  await payload.sendEmail({
    to: opts.email,
    subject: `${opts.code} is your Jood login code`,
    html,
    text,
  });
}

/**
 * HTML for the "reset your password" email. Wired into the Users auth config
 * (`auth.forgotPassword.generateEmailHTML`) so the link points at the
 * STOREFRONT reset page (`/reset-password?token=…`) instead of Payload's
 * default admin reset route. Delivery uses the configured email adapter +
 * `serverURL`.
 */
export function resetPasswordEmailHTML(opts: {
  siteUrl: string;
  token: string;
  name?: string | null;
}): string {
  const url = (opts.siteUrl || "https://joodlife.com").replace(/\/$/, "");
  const resetUrl = `${url}/reset-password?token=${encodeURIComponent(opts.token)}`;
  const firstName =
    String(opts.name ?? "").trim().split(/\s+/)[0] || "there";

  return emailShell(
    `<h1 style="font-size:22px;margin:0 0 16px;color:#142e2a">Reset your password</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 20px;color:#142e2a">
       Hi ${escapeHtml(firstName)}, we received a request to reset the password for
       your JoodLife account. Click the button below to choose a new one. This
       link expires in 1 hour.
     </p>
     ${btn(resetUrl, "Reset my password")}
     <p style="font-size:13px;line-height:20px;color:#142e2a;opacity:.7;margin:12px 0 0">
       Or paste this link into your browser:<br />
       <a href="${resetUrl}" style="color:#142e2a;word-break:break-all">${escapeHtml(resetUrl)}</a>
     </p>
     <p style="font-size:13px;line-height:20px;color:#142e2a;opacity:.7;margin:12px 0 0">
       If you didn't request this, you can safely ignore this email — your
       password won't change.
     </p>`,
    { baseUrl: url, preheader: "Reset your JoodLife password" },
  );
}

export async function sendWelcomeEmail(
  payload: Payload,
  user: { email: string; name?: string | null }
): Promise<void> {
  const url = siteUrl();
  const firstName = String(user.name ?? "").trim().split(/\s+/)[0] || "there";
  // "Start My Assessment" opens the weight-loss questionnaire.
  const assessmentUrl = `${url}/consultation?product=weight-loss`;
  const howUrl = `${url}/#how-it-works`;
  const img = `${url}/assets/email`;
  const year = new Date().getFullYear();

  // Exact brand fonts from the Figma. @font-face upgrades supporting clients
  // (Apple/iOS Mail) to the real faces; the stacks fall back cleanly elsewhere.
  // Gilroy = display, Clearface = italic serif accents, Outfit = body (the
  // Figma's "Saans" is a geometric grotesque; Outfit is the closest we host).
  const GIL = `'Gilroy',Helvetica,Arial,sans-serif`;
  const SER = `'Clearface',Georgia,'Times New Roman',serif`;
  const SANS = `'Outfit',Helvetica,Arial,sans-serif`;
  const fonts = `
    @font-face{font-family:'Gilroy';font-weight:500;font-style:normal;font-display:swap;src:url('${url}/fonts/Gilroy-Medium.woff2') format('woff2')}
    @font-face{font-family:'Gilroy';font-weight:700;font-style:normal;font-display:swap;src:url('${url}/fonts/Gilroy-Bold.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:400;font-display:swap;src:url('${url}/fonts/Outfit-Regular.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:500;font-display:swap;src:url('${url}/fonts/Outfit-Medium.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:600;font-display:swap;src:url('${url}/fonts/Outfit-SemiBold.woff2') format('woff2')}
    @font-face{font-family:'Outfit';font-weight:700;font-display:swap;src:url('${url}/fonts/Outfit-Bold.woff2') format('woff2')}
    *{letter-spacing:0 !important}
    /* Mobile-only rows are hidden on desktop and revealed under 620px. */
    .m-only{display:none !important;max-height:0 !important;overflow:hidden !important;mso-hide:all}
    @media only screen and (max-width:620px){
      /* Collapse every fixed width so nothing forces sideways scroll */
      table.em-wrap,table.em-card,table.stack{width:100% !important;min-width:0 !important;max-width:100% !important}
      td.stack,th.stack{display:block !important;width:100% !important;box-sizing:border-box !important}
      /* Hero stacks: copy on top, collage underneath (kept at its natural size) */
      td.hero-text{display:block !important;width:100% !important;box-sizing:border-box !important;padding:24px 20px 4px !important}
      td.hero-art{display:block !important;width:100% !important;box-sizing:border-box !important;padding:0 0 0 !important;text-align:center !important}
      td.hero-art img{width:100% !important;max-width:286px !important;height:auto !important;margin:0 auto !important}
      /* How it works: let the copy column flex, keep the 73px thumb */
      td.hiw-copy{width:auto !important}
      /* CTA: drop the baked background, buttons full width, photo stacks below */
      td.cta-cell{height:auto !important;background-image:none !important;padding:24px 20px 20px !important}
      td.btn{display:block !important;width:100% !important;box-sizing:border-box !important;margin:0 0 10px !important}
      td.gap{display:none !important;height:0 !important;line-height:0 !important;font-size:0 !important}
      .m-only{display:block !important;max-height:none !important;overflow:visible !important}
      .m-only img{width:100% !important;max-width:280px !important;height:auto !important}
      /* Footer stacks */
      td.f-links{display:block !important;width:100% !important;text-align:center !important;padding:0 0 14px !important}
      td.f-logo{display:block !important;width:100% !important;text-align:center !important}
      .f-badges{text-align:center !important}
      .f-badges img{max-width:100% !important;height:auto !important}
    }
  `;

  // Step row — exact Figma geometry: 73px thumb (r6, per-row height), 12px
  // gap, 20px round badge, title at +28, body at +52. Rows are 16px apart.
  const step = (
    n: string,
    thumb: string,
    th: number,
    title: string,
    body: string,
    last = false,
  ) => `
    <tr>
      <td width="73" valign="top" style="width:73px;padding:0 12px ${last ? 0 : 16}px 0;font-size:0;line-height:0">
        <img src="${thumb}" alt="" width="73" height="${th}" style="width:73px;height:${th}px;display:block;border:0;border-radius:6px" />
      </td>
      <td class="hiw-copy" valign="top" style="padding:0 0 ${last ? 0 : 16}px">
        <img src="${img}/num-${n}.png" alt="${n}" width="20" height="20" style="width:20px;height:20px;display:block;border:0" />
        <p style="margin:8px 0 4px;font-family:${SANS};font-size:16px;font-weight:500;line-height:20px;color:#040404">${title}</p>
        <p style="margin:0;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:#040404">${body}</p>
      </td>
    </tr>`;

  const inner = `
    <!-- Hero — Figma geometry: 580 cream card (radius 20), text column 263px
         on the left, and the 286x457 collage flush to the card's top-right
         (its tiles + rounded outer corners are baked into the one image, so
         every client renders it identically). -->
    <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;background:#f7f9f2;border-radius:20px">
      <tr>
        <td class="hero-text" valign="middle" style="padding:24px 15px 24px 16px">
          <h1 style="margin:0;font-family:${GIL};font-size:29px;font-weight:500;line-height:40px;color:${BRAND}">Your Journey</h1>
          <p style="margin:0 0 18px;font-family:${SER};font-style:italic;font-size:48px;font-weight:400;line-height:40px;color:${BRAND}">Start Here</p>
          <p style="margin:0 0 20px;font-family:${SANS};font-size:14px;font-weight:400;line-height:16px;color:${BRAND}">
            We make weight-loss simple with clinician-led care, personalised treatment options, and ongoing support all from home.
          </p>
          <a href="${assessmentUrl}" style="display:inline-block;font-family:${SANS};background:${BRAND};color:#ffffff;text-decoration:none;width:133px;padding:13px 22px;border-radius:8px;font-size:14px;font-weight:500;line-height:20px;text-align:center">Start My Assessment</a>
        </td>
        <td class="hero-art" width="286" valign="top" style="width:286px;padding:0;font-size:0;line-height:0">
          <img src="${img}/wl-collage.jpg" alt="" width="286" height="457" style="width:286px;height:457px;display:block;border:0" />
        </td>
      </tr>
    </table>

    <!-- How it works — Figma: 580 cream card r20, heading 16/28, rows from
         y=70 with 20px side padding and 16px row gaps -->
    <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;margin-top:16px;background:#f7f9f2;border-radius:20px">
      <tr><td style="padding:28px 20px">
        <h2 style="margin:0 0 16px;font-family:${GIL};font-size:25px;font-weight:700;line-height:26px;color:${BRAND};text-align:center">Here&rsquo;s how it <span style="font-family:${SER};font-style:italic;font-weight:400">works</span></h2>
        <table role="presentation" width="540" cellpadding="0" cellspacing="0" class="stack" style="width:540px;max-width:100%">
          ${step("01", `${img}/welcome-step1.jpg`, 72, "Tell us about your goals.", "Complete a short online assessment so we understand your needs.")}
          ${step("02", `${img}/welcome-step2.jpg`, 91, "Our pharmacy team checks your suitability.", "Your answers are reviewed against clinical eligibility criteria by our GPhC-registered pharmacy.")}
          ${step("03", `${img}/welcome-step3.jpg`, 72, "Receive your next step.", "If your treatment is suitable, we&rsquo;ll guide you from there.", true)}
        </table>
      </td></tr>
    </table>

    <!-- CTA banner — Figma 580x234 r12. Gradient + cut-out photo are baked
         into one background image (email clients can't be trusted with CSS
         gradients); the heading sits in a 266px column at y=57 and the two
         177x44 r8 buttons at y=157 — they span to x=382, so they must NOT be
         nested inside the 266px text column. bgcolor is the Outlook fallback.
         On mobile the background is dropped and the photo stacks underneath. -->
    <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;margin-top:16px;border-radius:12px">
      <tr>
        <td class="cta-cell" background="${img}/cta-banner.jpg" bgcolor="#1d4038" valign="top" height="234" style="height:234px;box-sizing:border-box;border-radius:12px;background-color:#1d4038;background-image:url('${img}/cta-banner.jpg');background-repeat:no-repeat;background-position:top left;background-size:580px 234px;padding:57px 16px 0 16px">
          <table role="presentation" width="382" cellpadding="0" cellspacing="0" class="stack" style="width:382px;max-width:100%">
            <tr><td class="stack" style="padding:0 0 20px">
              <table role="presentation" width="266" cellpadding="0" cellspacing="0" class="stack" style="width:266px;max-width:100%"><tr><td>
                <p style="margin:0;font-size:25px;line-height:27px;color:#ffffff">
                  <span style="font-family:${SANS};font-weight:700">It takes a few minutes. There&rsquo;s no </span><span style="font-family:${SER};font-style:italic;font-weight:400">commitment to begin.</span>
                </p>
              </td></tr></table>
            </td></tr>
            <tr><td class="stack">
              <table role="presentation" cellpadding="0" cellspacing="0" class="stack" style="max-width:100%"><tr>
                <td width="177" height="44" align="center" valign="middle" bgcolor="#ffffff" class="btn" style="width:177px;height:44px;background:#ffffff;border-radius:8px">
                  <a href="${assessmentUrl}" style="display:block;font-family:${SANS};font-size:14px;font-weight:500;line-height:44px;color:#052016;text-decoration:none">Start My Assessment</a>
                </td>
                <td width="12" class="gap">&nbsp;</td>
                <td width="177" height="44" align="center" valign="middle" class="btn" style="width:177px;height:44px;border:1px solid rgba(255,255,255,.6);border-radius:8px">
                  <a href="${howUrl}" style="display:block;font-family:${SANS};font-size:14px;font-weight:500;line-height:42px;color:#ffffff;text-decoration:none">See How Jood Works</a>
                </td>
              </tr></table>
            </td></tr>
            <!-- mobile-only: the cut-out photo stacks below the buttons -->
            <tr class="m-only"><td align="right" style="padding:16px 0 0;font-size:0;line-height:0">
              <img src="${img}/welcome-cta.png" alt="" width="240" style="width:240px;max-width:100%;height:auto;display:inline-block;border:0" />
            </td></tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="font-family:${SANS};font-size:12px;line-height:18px;color:rgba(20,46,42,.6);margin:22px 0 0;text-align:center">
      This account is registered to <strong>${escapeHtml(user.email)}</strong>. If you didn&rsquo;t create it, please ignore this email.
    </p>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${fonts}</style></head>
<body style="margin:0;padding:0;background:#eef1e9;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your journey starts here — begin your free assessment.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1e9;padding:24px 0">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="em-wrap" style="width:600px;max-width:96%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:${SANS}">
      <!-- WELCOME strip -->
      <tr><td style="background:${BRAND};padding:13px 24px;text-align:center">
        <span style="font-family:${GIL};font-size:14px;font-weight:500;color:#ffffff">Welcome To JOODLIFE</span>
      </td></tr>
      <!-- Body -->
      <tr><td style="padding:20px 10px 24px;color:${BRAND}">
        ${inner}
      </td></tr>
      <!-- Footer — Figma 600x413, 28px inset (544 content). Per-character
           weights from the file: "Questions? " Medium(500) + "Talk to our
           team" Regular(400); "Email us at " Regular(400) + the address
           Bold(700). Two hairline dividers: after the email line and after
           the badge row. Legal is 14px/18 in solid white. -->
      <tr><td style="background:${BRAND};padding:40px 28px 20px">
        <p style="margin:0 0 10px;font-family:${SANS};font-size:16px;line-height:20px;color:#fcfbf8;text-align:center">
          <span style="font-weight:500">Questions?</span> <a href="${url}/support" style="font-weight:400;color:#fcfbf8;text-decoration:none">Talk to our team</a>
        </p>
        <p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:20px;color:#fcfbf8;text-align:center">
          <span style="font-weight:400">Email us at</span> <a href="mailto:hello@joodlife.com" style="font-weight:700;color:#fcfbf8;text-decoration:none">hello@joodlife.com</a>
        </p>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <table role="presentation" width="544" cellpadding="0" cellspacing="0" class="stack" style="width:544px;max-width:100%">
          <tr>
            <td class="f-links" valign="middle" style="padding:20px 0 0;font-family:${SANS};font-size:16px;font-weight:400;line-height:26px">
              <a href="${url}/shop" style="color:#fcfbf8;text-decoration:none">Treatments</a><br/>
              <a href="${url}/policies/privacy" style="color:#fcfbf8;text-decoration:none">Privacy Policy</a>
            </td>
            <td class="f-logo" valign="middle" align="right" style="padding:20px 0 0">
              <img src="${img}/jood-logo.png" alt="JOOD" width="218" height="61" style="width:218px;max-width:100%;height:auto;display:inline-block;border:0"/>
            </td>
          </tr>
        </table>
        <div class="f-badges" style="margin:8px 0 14px;text-align:right;font-size:0;line-height:0">
          <img src="${url}/assets/email/badges-row.png" alt="LegitScript Certified &middot; Registered Pharmacy 9012990 &middot; Apple Pay &middot; Google Pay &middot; Stripe" width="241" height="61" style="width:241px;max-width:100%;height:auto;display:inline-block;border:0"/>
        </div>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <p style="margin:26px 0 0;font-family:${SANS};font-size:14px;font-weight:400;line-height:18px;color:#ffffff;text-align:center">
          &copy; ${year} Jood. All rights reserved. Superintendent Pharmacist: Zahhaad Khalil (2228969)
          Powered by Jood Pharmacy, a GPhC-registered pharmacy (9012990) operating under Jood Ltd.
          Clinical, consultation and prescribing services are provided by UK-registered prescribers.
          All medicines are dispensed and delivered in accordance with GPhC and MHRA guidance.
          All Pharmacy operations are temporarily taking place at Weaverham Pharmacy (1029683).
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Welcome to JoodLife, ${firstName}!

Your journey starts here. We make weight loss simple with clinician-led care, personalised treatment options and ongoing support, all from home.

How it works:
1. Tell us about your goals — complete a short online assessment.
2. Our GPhC-registered pharmacy team checks your suitability.
3. Receive your next step — if suitable, we guide you from there.

Start your assessment: ${assessmentUrl}

Questions? Email us at hello@joodlife.com\n\nThis account is registered to ${user.email}. If you didn't create it, please ignore this email.`;

  await payload.sendEmail({
    to: user.email,
    subject: "Your JoodLife journey starts here",
    html,
    text,
  });
}

/**
 * "Why patients choose Jood" — the Day-2 education email.
 *
 * Objective: build trust and move a warm lead to start/finish the assessment.
 * Trigger: engaged lead, ~day 2, hasn't purchased.
 *
 * Built from the PHASE-1 Mail template 3 Figma (AQsuk7WCxmpJiGL94OxwCt,
 * node 1:339). Per the brief, the efficacy percentages, the BOGOF offer and
 * the "if prescribed" wording are deliberately NOT included; the compliant
 * "Treatment is subject to assessment and suitability." line is.
 *
 * The gradient panels + cut-out photography + Trustpilot lockups are baked
 * into images (email clients can't be trusted with CSS gradients or SVG), and
 * the copy sits on top as real text.
 */
export async function sendEducationEmail(
  payload: Payload,
  user: { email: string; name?: string | null },
): Promise<void> {
  const url = siteUrl();
  const assessmentUrl = `${url}/consultation?product=weight-loss`;
  const reviewsUrl = `${url}/#reviews`;
  const img = `${url}/assets/email`;
  const year = new Date().getFullYear();
  const { GIL, SANS } = EMAIL_FONTS;

  // Figma tracking is NEGATIVE, and emailFontCss() ships a global
  // `*{letter-spacing:0 !important}`. Inline !important is the only thing that
  // outranks it, so every text run carries its exact value from the file.
  const ls = (v: number) => `letter-spacing:${v}px !important`;

  const fonts = `${emailFontCss(url)}
    .m-only{display:none !important;max-height:0 !important;overflow:hidden !important;mso-hide:all}
    @media only screen and (max-width:620px){
      td.hero-cell{height:auto !important;background-image:none !important;background-color:#20463d !important;padding:26px 20px 0 !important}
      td.hero-cell h1{font-size:34px !important;line-height:37px !important}
      td.cta-cell{height:auto !important;background-image:none !important;background-color:#20463d !important;padding:26px 20px 24px !important}
      td.ben-copy{display:block !important;width:100% !important;box-sizing:border-box !important;padding:22px 20px 6px !important}
      td.ben-art{display:block !important;width:100% !important;box-sizing:border-box !important;padding:0 20px 20px !important;text-align:center !important}
      td.ben-art img{width:100% !important;max-width:280px !important;height:auto !important;border-radius:12px !important}
      .m-only{display:block !important;max-height:none !important;overflow:visible !important}
      .m-only img{width:100% !important;height:auto !important}
    }
  `;

  // One trust point. Figma: title 16.3/20, body 14/20, 4px apart, rows 19px apart.
  const item = (title: string, body: string, last = false) => `
    <tr><td style="padding:0 0 ${last ? 0 : 19}px">
      <p style="margin:0 0 4px;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:20px;${ls(-0.32)};color:#040404">${title}</p>
      <p style="margin:0;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;${ls(-0.32)};color:#040404">${body}</p>
    </td></tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${fonts}</style></head>
<body style="margin:0;padding:0;background:#eef1e9;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Clinician-led care, real support, all from home.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1e9;padding:24px 0">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="em-wrap" style="width:600px;max-width:96%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:${SANS}">

      <!-- Strapline strip: Figma 600x41, text y12 h17 -->
      <tr><td style="padding:12px 24px;text-align:center">
        <span style="font-family:${GIL};font-size:14px;font-weight:500;line-height:17px;${ls(-0.5)};color:${BRAND}">Clinician-led care, real support, all from home.</span>
      </td></tr>

      <!-- Hero 600x672. Gradient + JOOD mark + Trustpilot lockup + cut-out are
           baked in; headline y124 (490 wide) and sub y228 (334 wide) on top. -->
      <tr><td class="hero-cell" background="${img}/edu-hero.jpg" bgcolor="#20463d" valign="top" height="672" style="height:672px;box-sizing:border-box;background-color:#20463d;background-image:url('${img}/edu-hero.jpg');background-repeat:no-repeat;background-position:top center;background-size:600px 672px;padding:124px 55px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-only"><tr><td align="center" style="padding:0 0 14px;font-size:0;line-height:0">
          <img src="${img}/edu-m-top.jpg" alt="Trustpilot 4.4 (50+) reviews" width="335" style="width:335px;max-width:100%;height:auto;display:inline-block;border:0"/>
        </td></tr></table>
        <h1 style="margin:0 0 6px;font-family:${GIL};font-size:48px;font-weight:500;line-height:48px;${ls(-1.6)};color:#ffffff;text-align:center">Weight management, made for you</h1>
        <table role="presentation" width="334" cellpadding="0" cellspacing="0" align="center" class="stack" style="width:334px;max-width:100%"><tr><td>
          <p style="margin:0;font-family:${SANS};font-size:15px;font-weight:400;line-height:17px;${ls(-0.488)};color:#ffffff;text-align:center">
            Choosing where to start your weight-loss journey matters. Here&rsquo;s why thousands trust Jood.
          </p>
        </td></tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-only"><tr><td align="center" style="padding:18px 0 0;font-size:0;line-height:0">
          <img src="${img}/edu-m-women.jpg" alt="" width="335" style="width:335px;max-width:100%;height:auto;display:block;border:0"/>
        </td></tr></table>
      </td></tr>

      <!-- Why patients choose Jood. Figma card 580x425 r12 with 10px padding;
           two 280px columns, content flush to the card's top and bottom. -->
      <tr><td style="padding:20px 10px 0">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;background:#f7f9f2;border-radius:12px">
          <tr>
            <td class="ben-copy" width="280" valign="top" style="width:280px;padding:0 10px 0 10px">
              <h2 style="margin:0 0 24px;font-family:${GIL};font-size:25px;font-weight:700;line-height:26px;${ls(-0.488)};color:${BRAND}">Why patients choose Jood</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${item("Clinician-led care.", "Your assessment is reviewed by our UK pharmacy team to check your treatment is suitable and safe.")}
                ${item("Real support, not just supply.", "Message our team on WhatsApp whenever you need us. You&rsquo;re never left to figure it out alone.")}
                ${item("Discreet and convenient.", "Everything happens from home, with fast, private UK pharmacy delivery.")}
                ${item("Built around you.", "A plan that fits your goals and your life &mdash; with us beside you at every step.", true)}
              </table>
            </td>
            <td class="ben-art" width="280" valign="top" style="width:280px;padding:0 10px 0 0;font-size:0;line-height:0">
              <img src="${img}/edu-benefits.jpg" alt="" width="280" height="425" style="width:280px;height:425px;display:block;border:0;border-radius:12px" />
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- Trustpilot proof + assessment CTA. Figma panel 580x305 r12:
           heading y77 (340 wide), sub y143, buttons y214 (236x50, 12px gap). -->
      <tr><td style="padding:20px 10px 24px">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;border-radius:12px">
          <tr><td class="cta-cell" background="${img}/edu-cta.jpg" bgcolor="#20463d" valign="top" height="305" style="height:305px;box-sizing:border-box;border-radius:12px;background-color:#20463d;background-image:url('${img}/edu-cta.jpg');background-repeat:no-repeat;background-position:top left;background-size:580px 305px;padding:77px 48px 0">
            <table role="presentation" width="340" cellpadding="0" cellspacing="0" align="center" class="stack" style="width:340px;max-width:100%"><tr><td>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:25px;font-weight:700;line-height:26px;${ls(-0.488)};color:#ffffff;text-align:center">4.4 Rating on Trustpilot by patients across the UK.</p>
              <p style="margin:0 0 32px;font-family:${SANS};font-size:16.3px;font-weight:400;line-height:20px;${ls(-0.32)};color:#ffffff;text-align:center">When you&rsquo;re ready, your assessment takes just a few minutes.</p>
            </td></tr></table>
            <table role="presentation" width="484" cellpadding="0" cellspacing="0" class="stack" align="center" style="width:484px;max-width:100%"><tr>
              <td width="236" height="50" align="center" valign="middle" bgcolor="#ffffff" class="btn" style="width:236px;height:50px;background:#ffffff;border-radius:8px">
                <a href="${assessmentUrl}" style="display:block;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:50px;${ls(-0.32)};color:${BRAND};text-decoration:none">Start My Assessment</a>
              </td>
              <td width="12" class="gap">&nbsp;</td>
              <td width="236" height="50" align="center" valign="middle" class="btn" style="width:236px;height:50px;border:1px solid rgba(255,255,255,.6);border-radius:8px">
                <a href="${reviewsUrl}" style="display:block;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:48px;${ls(-0.32)};color:#ffffff;text-decoration:none">Read Patient Stories</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      <!-- Footer. Figma: contact 16.3/20 at y1588 & y1618, links 16.3/26,
           legal 14/18. -->
      <tr><td style="background:${BRAND};padding:40px 28px 20px">
        <p style="margin:0 0 10px;font-family:${SANS};font-size:16.3px;line-height:20px;${ls(-0.32)};color:#fcfbf8;text-align:center">
          <span style="font-weight:500">Questions?</span> <a href="${url}/support" style="font-weight:400;color:#fcfbf8;text-decoration:none">Talk to our team</a>
        </p>
        <p style="margin:0 0 16px;font-family:${SANS};font-size:16.3px;line-height:20px;${ls(-0.32)};color:#fcfbf8;text-align:center">
          <span style="font-weight:400">Email us at</span> <a href="mailto:hello@joodlife.com" style="font-weight:700;color:#fcfbf8;text-decoration:none">hello@joodlife.com</a>
        </p>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <table role="presentation" width="544" cellpadding="0" cellspacing="0" class="stack" style="width:544px;max-width:100%">
          <tr>
            <td class="f-links" valign="middle" style="padding:20px 0 0;font-family:${SANS};font-size:16.3px;font-weight:400;line-height:26px;${ls(-0.32)}">
              <a href="${url}/shop" style="color:#fcfbf8;text-decoration:none">Treatments</a><br/>
              <a href="${url}/policies/privacy" style="color:#fcfbf8;text-decoration:none">Privacy Policy</a>
            </td>
            <td class="f-logo" valign="middle" align="right" style="padding:20px 0 0">
              <img src="${img}/jood-logo.png" alt="JOOD" width="218" height="61" style="width:218px;max-width:100%;height:auto;display:inline-block;border:0"/>
            </td>
          </tr>
        </table>
        <div class="f-badges" style="margin:8px 0 14px;text-align:right;font-size:0;line-height:0">
          <img src="${img}/badges-row.png" alt="LegitScript Certified &middot; Registered Pharmacy 9012990 &middot; Apple Pay &middot; Google Pay &middot; Stripe" width="241" height="61" style="width:241px;max-width:100%;height:auto;display:inline-block;border:0"/>
        </div>
        <div style="border-top:1px solid rgba(255,255,255,.28);font-size:0;line-height:0">&nbsp;</div>
        <p style="margin:26px 0 0;font-family:${SANS};font-size:14px;font-weight:400;line-height:18px;${ls(-0.32)};color:#ffffff;text-align:center">
          Treatment is subject to assessment and suitability.
        </p>
        <p style="margin:10px 0 0;font-family:${SANS};font-size:11px;font-weight:400;line-height:15px;${ls(-0.32)};color:rgba(255,255,255,.62);text-align:center">
          &copy; ${year} Jood. Jood Pharmacy is a GPhC-registered pharmacy (9012990). Superintendent Pharmacist: Zahhaad Khalil (2228969).
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Why patients choose Jood

Weight management, made for you.
Choosing where to start your weight-loss journey matters. Here's why thousands trust Jood.

- Clinician-led care. Your assessment is reviewed by our UK pharmacy team to check your treatment is suitable and safe.
- Real support, not just supply. Message our team on WhatsApp whenever you need us.
- Discreet and convenient. Everything happens from home, with fast, private UK pharmacy delivery.
- Built around you. A plan that fits your goals and your life.

4.4 rating on Trustpilot by patients across the UK.
When you're ready, your assessment takes just a few minutes.

Start your assessment: ${assessmentUrl}

Questions? Email us at hello@joodlife.com
Treatment is subject to assessment and suitability.`;

  await payload.sendEmail({
    to: user.email,
    subject: "Why patients choose Jood",
    html,
    text,
  });
}

/**
 * Order-confirmation ("thank you for your purchase") email. Sent right after
 * an order is created at checkout. Delivery uses the same configured email
 * adapter — so it only actually sends when SMTP env vars are present.
 */
export type OrderEmailItem = {
  title: string;
  dose?: string | null;
  quantity: number;
  price?: number | null;
  imageUrl?: string | null;
};

/** Emails need ABSOLUTE image URLs — prefix relative /assets paths with the
 *  site origin; leave full http(s) URLs (e.g. Vercel blob) untouched. */
function absoluteImageUrl(src: string | null | undefined, base: string): string | null {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  return `${base}${src.startsWith("/") ? "" : "/"}${src}`;
}

/**
 * "We're with you at every step" — the early-adjustment check-in.
 *
 * Objective: reassure through the early-adjustment period and reduce early
 * drop-off. Trigger: ~day 2-3 after the estimated first dose.
 *
 * Built from the PHASE-2 POST-PURCHASE / ONBOARDING Figma
 * (uOSw051KQzaNQzg29oxmag, node 1:348). Gradients, the Trustpilot lockup and
 * the cut-out photography are baked into images because email clients can't
 * be relied on for CSS gradients or SVG; the two content cards use real
 * <img> columns so they stack on their own at narrow widths.
 */
export async function sendOnboardingCheckInEmail(
  payload: Payload,
  user: { email: string; name?: string | null },
): Promise<void> {
  const url = siteUrl();
  const img = `${url}/assets/email`;
  const waLink = "https://wa.me/447756099075";
  const tipsUrl = `${url}/support`;
  const { GIL, SER, SANS } = EMAIL_FONTS;

  // Figma tracking is negative and emailFontCss() ships a global
  // `*{letter-spacing:0 !important}`, so each run carries its own value with
  // inline !important to outrank it.
  const ls = (v: number) => `letter-spacing:${v}px !important`;

  const fonts = `${emailFontCss(url)}
    .m-only{display:none !important;max-height:0 !important;overflow:hidden !important;mso-hide:all}
    @media only screen and (max-width:620px){
      td.hero-cell{height:auto !important;background-image:none !important;background-color:#20463d !important;padding:26px 20px 0 !important}
      td.hero-cell h1{font-size:34px !important;line-height:37px !important}
      td.cta-cell{height:auto !important;background-image:none !important;background-color:#20463d !important;padding:26px 20px 24px !important}
      td.p2-copy{display:block !important;width:100% !important;box-sizing:border-box !important;padding:22px 20px 4px !important}
      td.p2-art{display:block !important;width:100% !important;box-sizing:border-box !important;padding:0 !important;text-align:center !important}
      td.p2-art img{width:100% !important;max-width:100% !important;height:auto !important;border-radius:0 0 12px 12px !important}
      .m-only{display:block !important;max-height:none !important;overflow:visible !important}
      .m-only img{width:100% !important;height:auto !important}
    }
  `;

  /** One numbered reminder: 16px gradient circle + copy. */
  const reminder = (n: string, text: string, last = false) => `
    <tr>
      <td width="20" valign="top" style="width:20px;padding:0 0 ${last ? 0 : 23}px;font-size:0;line-height:0">
        <img src="${img}/p2-num-${n}.png" alt="${n}" width="16" height="16" style="width:16px;height:16px;display:block;border:0"/>
      </td>
      <td valign="top" style="padding:0 0 ${last ? 0 : 23}px 15px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;${ls(-0.32)};color:#040404">
        ${text}
      </td>
    </tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${fonts}</style></head>
<body style="margin:0;padding:0;background:#eef1e9;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">The early days can take some adjusting &mdash; we&rsquo;ve got you.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1e9;padding:24px 0">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="em-wrap" style="width:600px;max-width:96%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:${SANS}">

      <!-- Strapline strip: Figma 600x41, text y12 -->
      <tr><td style="padding:12px 24px;text-align:center">
        <span style="font-family:${GIL};font-size:14px;font-weight:500;line-height:17px;${ls(-0.5)};color:${BRAND}">The early days can take some adjusting &mdash; we&rsquo;ve got you.</span>
      </td></tr>

      <!-- Hero 600x660: gradient + JOOD mark + Trustpilot lockup + cut-out
           baked in; headline y124 and sub y216 sit on top as real text. -->
      <tr><td class="hero-cell" background="${img}/p2-hero.jpg" bgcolor="#20463d" valign="top" height="660" style="height:660px;box-sizing:border-box;background-color:#20463d;background-image:url('${img}/p2-hero.jpg');background-repeat:no-repeat;background-position:top center;background-size:600px 660px;padding:124px 102px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-only"><tr><td align="center" style="padding:0 0 14px;font-size:0;line-height:0">
          <img src="${img}/p2-m-top.jpg" alt="Trustpilot 4.4 (50+) reviews" width="335" style="width:335px;max-width:100%;height:auto;display:inline-block;border:0"/>
        </td></tr></table>
        <h1 style="margin:0 0 6px;font-family:${GIL};font-size:48px;font-weight:500;line-height:48px;${ls(-1.6)};color:#ffffff;text-align:center">We&rsquo;re with you at <span style="font-family:${SER};font-style:italic;font-weight:400">every step</span></h1>
        <table role="presentation" width="286" cellpadding="0" cellspacing="0" align="center" class="stack" style="width:286px;max-width:100%"><tr><td>
          <p style="margin:0;font-family:${SANS};font-size:15px;font-weight:400;line-height:17px;${ls(-0.488)};color:#ffffff;text-align:center">
            You&rsquo;ve started &mdash; that&rsquo;s a big step, and you should feel good about it.
          </p>
        </td></tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-only"><tr><td align="center" style="padding:18px 0 0;font-size:0;line-height:0">
          <img src="${img}/p2-m-women.jpg" alt="" width="335" style="width:335px;max-width:100%;height:auto;display:block;border:0"/>
        </td></tr></table>
      </td></tr>

      <!-- "That's completely normal" card. Figma 580x234 r12 cream, copy 344
           wide at x26, clinician cut-out filling the right 268px. -->
      <tr><td style="padding:32px 10px 0">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;background:#f7f9f2;border-radius:12px">
          <tr>
            <td class="p2-copy" width="312" valign="middle" style="width:312px;padding:16px 0 16px 26px">
              <p style="margin:0;font-family:${GIL};font-size:25px;font-weight:700;line-height:26px;${ls(-0.488)};color:${BRAND}">
                The first few days can take a little adjusting as your body settles in.
                <span style="font-family:${SER};font-style:italic;font-weight:400">That&rsquo;s completely normal.</span>
              </p>
            </td>
            <td class="p2-art" width="268" valign="bottom" align="right" style="width:268px;padding:0;font-size:0;line-height:0">
              <img src="${img}/p2-clinician.jpg" alt="" width="268" height="234" style="width:268px;height:234px;display:block;border:0;border-radius:0 12px 12px 0"/>
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- "A few gentle reminders" card. Figma 580x205 r12, two 280 columns. -->
      <tr><td style="padding:32px 10px 0">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;background:#f7f9f2;border-radius:12px">
          <tr>
            <td class="p2-copy" width="300" valign="top" style="width:300px;padding:0 10px 0 20px">
              <h2 style="margin:0 0 24px;font-family:${GIL};font-size:25px;font-weight:700;line-height:26px;${ls(-0.488)};color:${BRAND}">A few gentle reminders:</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${reminder("01", "Drink plenty of water.")}
                ${reminder("02", "Eat slowly and listen to your body.")}
                ${reminder("03", "Smaller, lighter meals can feel easier at first.", true)}
              </table>
            </td>
            <td class="p2-art" width="280" valign="top" style="width:280px;padding:0;font-size:0;line-height:0">
              <img src="${img}/p2-reminders.jpg" alt="" width="280" height="205" style="width:280px;height:205px;display:block;border:0;border-radius:12px"/>
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- "We're here to help" CTA. Figma panel 580x293 r12: heading y40,
           body y80 (340 wide), reassurance y151, buttons y203 (50 tall). -->
      <tr><td style="padding:32px 10px 24px">
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" class="em-card" style="width:580px;max-width:100%;border-radius:12px">
          <tr><td class="cta-cell" background="${img}/p2-cta.jpg" bgcolor="#20463d" valign="top" height="293" style="height:293px;box-sizing:border-box;border-radius:12px;background-color:#20463d;background-image:url('${img}/p2-cta.jpg');background-repeat:no-repeat;background-position:top left;background-size:580px 293px;padding:40px 8px 0">
            <p style="margin:0 0 14px;font-family:${GIL};font-size:25px;font-weight:700;line-height:26px;${ls(-0.488)};color:#ffffff;text-align:center">We&rsquo;re here to help.</p>
            <table role="presentation" width="340" cellpadding="0" cellspacing="0" align="center" class="stack" style="width:340px;max-width:100%"><tr><td>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:16.3px;font-weight:400;line-height:20px;${ls(-0.32)};color:#ffffff;text-align:center">
                If anything doesn&rsquo;t feel right, or you&rsquo;re just not sure about something, please don&rsquo;t sit on it. Message our team and we&rsquo;ll help.
              </p>
              <p style="margin:0 0 32px;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:20px;${ls(-0.32)};color:#ffffff;text-align:center">
                You&rsquo;re not doing this alone.
              </p>
            </td></tr></table>
            <table role="presentation" width="564" cellpadding="0" cellspacing="0" class="stack" align="center" style="width:564px;max-width:100%"><tr>
              <td width="269" height="50" align="center" valign="middle" bgcolor="#ffffff" class="btn" style="width:269px;height:50px;box-sizing:border-box;background:#ffffff;border:1px solid #d3dabe;border-radius:8px">
                <a href="${waLink}" style="display:block;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:48px;${ls(-0.32)};color:${BRAND};text-decoration:none">Message Our Team On WhatsApp</a>
              </td>
              <td width="6" class="gap">&nbsp;</td>
              <td width="289" height="50" align="center" valign="middle" class="btn" style="width:289px;height:50px;box-sizing:border-box;border:1px solid #ffffff;border-radius:8px">
                <a href="${tipsUrl}" style="display:block;font-family:${SANS};font-size:16.3px;font-weight:500;line-height:48px;${ls(-0.32)};color:#ffffff;text-decoration:none">Read Our Getting-Started Tips</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      <!-- Compliance line the Figma carries above the footer. -->
      <tr><td style="padding:0 28px 22px">
        <p style="margin:0;font-family:${SANS};font-size:14px;font-weight:400;line-height:18px;${ls(-0.32)};color:${BRAND};opacity:.75;text-align:center">
          Treatment is subject to assessment and suitability.
        </p>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `We're with you at every step

You've started — that's a big step, and you should feel good about it.

The first few days can take a little adjusting as your body settles in.
That's completely normal.

A few gentle reminders:
1. Drink plenty of water.
2. Eat slowly and listen to your body.
3. Smaller, lighter meals can feel easier at first.

We're here to help. If anything doesn't feel right, or you're just not sure
about something, please don't sit on it. Message our team and we'll help.
You're not doing this alone.

Message our team on WhatsApp: ${waLink}
Read our getting-started tips: ${tipsUrl}

Questions? Email us at hello@joodlife.com
Treatment is subject to assessment and suitability.`;

  await payload.sendEmail({
    to: user.email,
    subject: "We're with you at every step",
    html,
    text,
  });
}

export async function sendOrderConfirmationEmail(
  payload: Payload,
  opts: {
    email: string;
    name?: string | null;
    orderNumber: string;
    total: number;
    items: OrderEmailItem[];
    isReorder?: boolean;
    phone?: string | null;
    shippingAddress?: string | null;
  }
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const gbp = (n: number) =>
    `£${Number(n || 0).toLocaleString("en-GB", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;


  // PHASE-2 Figma "Order Confirmation — What Happens Next": dark strip, green
  // hero with the two-women cut-out bleeding off the card, cream "What Happens
  // Next" steps, green reassurance CTA, shared pharmacy footer. The photos sit
  // behind the copy as full-card background art (same technique as the
  // assessment nudge) so they can bleed to the card edges; narrow screens drop
  // the background and stack the photo instead.
  const { GIL, SER, SANS } = EMAIL_FONTS;
  const img = `${url}/assets/email`;
  // /profile is where a signed-in customer sees their orders and status.
  const trackUrl = `${url}/profile`;
  const waLink = "https://wa.me/447756099075";
  const addrHtml = (opts.shippingAddress ?? "")
    .split(/\s*,\s*|\n/)
    .map((l) => escapeHtml(l.trim()))
    .filter(Boolean)
    .join("<br/>");
  const detailRow = (labelText: string, valueHtml: string) =>
    `<tr>
       <td style="padding:4px 12px 4px 0;font-family:${SANS};font-size:13px;color:${BRAND};opacity:.65;white-space:nowrap;vertical-align:top">${labelText}</td>
       <td style="padding:4px 0;font-family:${SANS};font-size:13px;color:${BRAND};vertical-align:top">${valueHtml || "&mdash;"}</td>
     </tr>`;

  const step = (n: string, thumb: string, title: string, body: string, last = false) => `
    <tr>
      <td width="84" valign="top" style="width:84px;padding:0 12px ${last ? 0 : 18}px 0;font-size:0;line-height:0">
        <img src="${img}/${thumb}" alt="" width="84" height="84" style="width:84px;height:84px;display:block;border:0;border-radius:6px"/>
      </td>
      <td valign="top" style="padding:0 0 ${last ? 0 : 18}px">
        <img src="${img}/num-${n}.png" alt="${n}" width="20" height="20" style="width:20px;height:20px;display:block;border:0"/>
        <p style="margin:8px 0 4px;font-family:${SANS};font-size:15px;font-weight:600;line-height:20px;color:${BRAND}">${title}</p>
        <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:${BRAND}">${body}</p>
      </td>
    </tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${emailFontCss(url)}
    @media only screen and (max-width:620px){
      td.bgcard{background-image:none !important;height:auto !important;padding:0 0 0 !important}
      table.meas{width:100% !important}
      table.meas td{padding:30px 20px 0 !important}
      img.mob-art{display:block !important;width:100% !important;max-width:300px !important;max-height:none !important;height:auto !important;margin:18px auto 0 !important;border-radius:0 0 14px 14px}
    }</style></head>
<body style="margin:0;padding:0;background:#ffffff;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Order ${escapeHtml(opts.orderNumber)} confirmed &mdash; here&rsquo;s exactly what happens from here.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
  <tr><td align="center">
    <table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;font-family:${SANS}">

      <!-- Strip -->
      <tr><td style="background:#1b3f37;padding:10px 18px;text-align:center">
        <span style="font-family:${SANS};font-size:11px;font-weight:500;line-height:15px;color:#fcfbf8;text-transform:uppercase">Here&rsquo;s exactly what happens from here.</span>
      </td></tr>

      <!-- Hero -->
      <tr><td style="padding:12px 10px 0">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:#132c27;border-radius:14px">
          <tr><td class="bgcard" height="314" valign="top" background="${img}/confirm-hero-card.png" style="height:314px;background-color:#132c27;background-image:url('${img}/confirm-hero-card-2x.png');background-size:580px 314px;background-repeat:no-repeat;background-position:left top;border-radius:14px;padding:0">
            <table role="presentation" class="meas" width="318" cellpadding="0" cellspacing="0" style="width:318px"><tr><td style="padding:62px 0 0 18px">
              <p style="margin:0;font-family:${GIL};font-size:26px;font-weight:500;line-height:32px;color:#ffffff">Thank you</p>
              <p style="margin:0 0 10px;font-family:${SER};font-style:italic;font-size:40px;line-height:44px;color:#ffffff">Your Order Is<br/>Confirmed.</p>
              <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:600;line-height:18px;color:#ffffff">Order <span style="font-weight:700">#${escapeHtml(opts.orderNumber)}</span></p>
            </td></tr></table>
            <img class="mob-art" src="${img}/confirm-hero-m.png" alt="" width="260" style="display:none;width:0;max-height:0;overflow:hidden;border:0"/>
          </td></tr>
        </table>
      </td></tr>

      <!-- What happens next -->
      <tr><td style="padding:14px 10px 0">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:#f4f7ee;border-radius:14px">
          <tr><td style="padding:26px 20px 26px">
            <p style="margin:0 0 20px;font-size:22px;line-height:28px;color:${BRAND};text-align:center">
              <span style="font-family:${GIL};font-weight:500">What Happens </span><span style="font-family:${SER};font-style:italic;font-weight:400">Next</span>
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${step("01", "confirm-step1.jpg", "Suitability check.", "Our pharmacy team reviews your assessment to make sure your treatment is right for you.")}
              ${step("02", "confirm-step2.jpg", "We prepare your order.", "Once everything&rsquo;s confirmed, your treatment is dispensed by our UK pharmacy.")}
              ${step("03", "confirm-step3.jpg", "Discreet delivery.", "It&rsquo;s sent to you in plain, private packaging.", true)}
            </table>
          </td></tr>
        </table>
      </td></tr>

      <!-- Reassurance CTA -->
      <tr><td style="padding:14px 10px 22px">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:${BRAND};border-radius:14px">
          <tr><td style="padding:30px 24px 28px;text-align:center">
            <table role="presentation" class="meas" width="400" align="center" cellpadding="0" cellspacing="0" style="width:400px;max-width:100%;margin:0 auto"><tr><td style="text-align:center">
              <p style="margin:0 0 12px;font-size:22px;line-height:28px;color:#ffffff">
                <span style="font-family:${GIL};font-weight:500">We&rsquo;ll email you at each step, so you always </span><span style="font-family:${SER};font-style:italic;font-weight:400">know where things stand.</span>
              </p>
              <p style="margin:0 0 22px;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:rgba(255,255,255,.88)">
                Any questions in the meantime? Just message our team.
              </p>
            </td></tr></table>
            <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr>
              <td class="btn" width="177" style="width:177px;border-radius:8px;background:#ffffff">
                <a href="${trackUrl}" style="display:block;font-family:${SANS};color:${BRAND};text-decoration:none;padding:13px 8px;font-size:13px;font-weight:600;line-height:18px;text-align:center;white-space:nowrap">Track My Order</a>
              </td>
              <td class="gap" width="12"></td>
              <td class="btn" width="177" style="width:177px;border-radius:8px;border:1px solid rgba(255,255,255,.55)">
                <a href="${waLink}" style="display:block;font-family:${SANS};color:#ffffff;text-decoration:none;padding:12px 8px;font-size:13px;font-weight:600;line-height:18px;text-align:center;white-space:nowrap">Talk To Our Team</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      <!-- Your details -->
      <tr><td style="padding:0 10px 4px">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:#f4f7ee;border-radius:14px">
          <tr><td style="padding:22px 22px 20px">
            <p style="margin:0 0 12px;font-family:${SANS};font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${BRAND}">Your details</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${detailRow("Name", escapeHtml(String(opts.name ?? "").trim()))}
              ${detailRow("Email", escapeHtml(opts.email))}
              ${detailRow("Phone", escapeHtml(String(opts.phone ?? "").trim()))}
              ${detailRow("Delivery address", addrHtml)}
              ${detailRow("Billing address", "Same as delivery address")}
            </table>
            <p style="margin:12px 0 0;font-family:${SANS};font-size:13px;line-height:19px;color:${BRAND}">
              Please check these carefully. If anything here is incorrect, contact us <strong>immediately</strong> so we can fix it before your order is dispatched.
            </p>
          </td></tr>
        </table>
      </td></tr>

      <!-- Urgent contact -->
      <tr><td style="padding:0 10px 18px">
        <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:${BRAND};text-align:center">
          Have an urgent question, or need to update any of your details? <a href="${waLink}" style="color:${BRAND};font-weight:700;text-decoration:underline">Message us on WhatsApp</a>.
        </p>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Thank you, ${firstName} — your order is confirmed.

Order ${opts.orderNumber}
${opts.items.map((it) => `- ${it.title}${it.dose ? ` (${it.dose})` : ""} x ${it.quantity}`).join("\n")}
Total: ${gbp(opts.total)}

What happens next
1. Suitability check — our pharmacy team reviews your assessment to make sure your treatment is right for you.
2. We prepare your order — once everything's confirmed, your treatment is dispensed by our UK pharmacy.
3. Discreet delivery — it's sent to you in plain, private packaging.

We'll email you at each step, so you always know where things stand.
Track your order: ${trackUrl}
Talk to our team on WhatsApp: ${waLink}`;

  // Short product summary for the subject lines, e.g. "Mounjaro (5 mg)" or
  // "Wegovy Pills +1 more".
  const firstItem = opts.items[0];
  const firstLabel = firstItem
    ? `${firstItem.title}${firstItem.dose ? ` (${firstItem.dose})` : ""}`
    : "Your order";
  const productSummary =
    opts.items.length > 1
      ? `${firstLabel} +${opts.items.length - 1} more`
      : firstLabel;

  // Customer confirmation — subject now leads with the product + price.
  await payload.sendEmail({
    to: opts.email,
    subject: `${productSummary} — ${gbp(opts.total)} · Order ${opts.orderNumber}`,
    html,
    text,
  });

  // Admin/ops notification — so the team sees every purchase and can
  // dispatch it. Sent to ORDER_NOTIFY_EMAIL (falls back to the seed admin,
  // then hello@joodlife.com). Fire-and-forget: never breaks the customer email.
  const adminTo = (
    process.env.ORDER_NOTIFY_EMAIL ||
    process.env.SEED_ADMIN_EMAIL ||
    "hello@joodlife.com"
  ).trim();
  if (adminTo) {
    const adminRows = opts.items
      .map((it) => {
        const name = escapeHtml(`${it.title}${it.dose ? ` — ${it.dose}` : ""}`);
        const qty = Math.max(1, Number(it.quantity) || 1);
        const line = it.price != null ? gbp(Number(it.price) * qty) : "";
        const img = absoluteImageUrl(it.imageUrl, url);
        const imgCell = img
          ? `<td width="52" style="padding:6px 10px 6px 0;vertical-align:middle"><img src="${img}" width="44" height="44" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover;display:block;background:#f2ecf2" /></td>`
          : "";
        return `<tr>
          ${imgCell}
          <td style="padding:6px 0;font-size:14px;color:#142e2a;vertical-align:middle">${name} × ${qty}</td>
          <td style="padding:6px 0;font-size:14px;color:#142e2a;text-align:right;vertical-align:middle">${line}</td>
        </tr>`;
      })
      .join("");
    const adminHtml = emailShell(
      `<h1 style="font-size:20px;margin:0 0 8px;color:#142e2a">New order — ${escapeHtml(opts.orderNumber)}</h1>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:#142e2a">
         <strong>${escapeHtml(opts.name || "Customer")}</strong>
         (${escapeHtml(opts.email)}) placed an order${opts.isReorder ? " (reorder)" : ""}.
       </p>
       <table style="width:100%;border-collapse:collapse;border-top:1px solid #e7e8e3;border-bottom:1px solid #e7e8e3;margin:0 0 8px">
         ${adminRows}
       </table>
       <p style="font-size:15px;font-weight:700;margin:0 0 18px;text-align:right;color:#142e2a">Total: ${gbp(opts.total)}</p>
       ${btn(`${url}/admin-tools/dispensing-queue`, "Open To Dispatch")}`,
      { preheader: `New order ${opts.orderNumber} from ${opts.name || opts.email}` },
    );
    const adminText = `New order ${opts.orderNumber}
Customer: ${opts.name || "Customer"} (${opts.email})${opts.isReorder ? " (reorder)" : ""}
${opts.items
  .map(
    (it) =>
      `- ${it.title}${it.dose ? ` (${it.dose})` : ""} x ${it.quantity}${
        it.price != null ? ` — ${gbp(Number(it.price) * Math.max(1, Number(it.quantity) || 1))}` : ""
      }`,
  )
  .join("\n")}
Total: ${gbp(opts.total)}
Dispatch: ${url}/admin-tools/dispensing-queue`;
    try {
      await payload.sendEmail({
        to: adminTo,
        subject: `New order ${opts.orderNumber} — ${productSummary} — ${gbp(opts.total)}`,
        html: adminHtml,
        text: adminText,
      });
    } catch {
      /* non-fatal — the customer confirmation already went out */
    }
  }
}

/**
 * Abandoned-cart reminder — nudges a shopper who left items in their cart
 * without completing checkout. Sent from the Abandoned Checkout queue (manual)
 * and the daily reminder cron (automated). A WhatsApp contact link is included
 * so recipients can reply on WhatsApp; the message itself goes via email.
 */
export async function sendAbandonedCartEmail(
  payload: Payload,
  opts: {
    email: string;
    name?: string | null;
    items?: Array<{ title?: string | null; dose?: string | null; quantity?: number }>;
    total?: number | null;
    whatsapp?: string | null;
  },
): Promise<void> {
  // Never send to someone who asked to stop (see lib/emailOptOuts.ts). Throws
  // so the admin "send reminder" button shows why instead of a false success.
  if (isOptedOutOfBasketReminders(opts.email)) {
    throw new Error("This customer asked not to receive basket reminder emails.");
  }
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const checkoutUrl = `${url}/checkout`;
  const waNumber = (opts.whatsapp ?? "447756099075").replace(/[^\d]/g, "");
  const waLink = `https://wa.me/${waNumber}`;

  const lines = (opts.items ?? [])
    .filter((i) => (i.title ?? "").trim())
    .map(
      (i) =>
        `<li style="margin:0 0 4px">${escapeHtml(String(i.title))}${
          i.dose ? ` · ${escapeHtml(String(i.dose))}` : ""
        }${i.quantity && i.quantity > 1 ? ` × ${i.quantity}` : ""}</li>`,
    )
    .join("");
  const itemsHtml = lines
    ? `<ul style="font-size:14px;line-height:20px;margin:0 0 16px;padding-left:18px;color:#142e2a">${lines}</ul>`
    : "";

  const html = emailShell(
    `<h1 style="font-size:22px;margin:0 0 12px;color:#142e2a">You left something behind, ${escapeHtml(firstName)}</h1>
     <p style="font-size:15px;line-height:22px;margin:0 0 16px;color:#142e2a">
       Your items are still saved in your basket. Pick up right where you left
       off — it only takes a moment to complete your order.
     </p>
     ${itemsHtml}
     ${btn(checkoutUrl, "Complete my order")}
     <p style="font-size:13px;line-height:20px;color:#142e2a;opacity:.75;margin:12px 0 0">
       Prefer to chat? Message us on
       <a href="${waLink}" style="color:#142e2a;font-weight:600">WhatsApp</a>
       and we'll help you finish up.
     </p>`,
    { preheader: "Your basket is waiting — complete your order" },
  );

  const text = `Hi ${firstName},

Your items are still saved in your basket — complete your order here: ${checkoutUrl}

Prefer to chat? Message us on WhatsApp: ${waLink}

From the team at ${url}.`;

  await payload.sendEmail({
    to: opts.email,
    subject: "You left items in your basket — complete your order",
    html,
    text,
  });
}

/**
 * "You're almost there" — assessment abandonment recovery.
 *
 * Sent to someone who started the questionnaire but never submitted it:
 * once a couple of hours later, then again the next day. Matches the
 * PHASE-1 Figma template (dark-green hero, cream "answers are saved" card,
 * pharmacy footer) using the same brand fonts as the welcome email.
 */
export async function sendAssessmentReminderEmail(
  payload: Payload,
  opts: {
    email: string;
    name?: string | null;
    /** Questionnaire to resume, e.g. "weight-loss". */
    productSlug?: string | null;
    /** 1 = the couple-of-hours nudge, 2 = the next-day follow-up. */
    attempt?: number;
  },
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const product = (opts.productSlug ?? "weight-loss").trim() || "weight-loss";
  const resumeUrl = `${url}/consultation?product=${encodeURIComponent(product)}`;
  const supportUrl = `${url}/support`;
  const img = `${url}/assets/email`;
  const second = Number(opts.attempt ?? 1) >= 2;
  const { GIL, SER, SANS } = EMAIL_FONTS;
  // The Figma card has a clinician photo bleeding off its right edge. Drop the
  // export in at public/assets/email/assessment-clinician.png and put that
  // filename here — the column appears and the copy narrows to suit. Left
  // empty, the card runs full width rather than showing a broken image.
  const clinicianArt = "assessment-clinician.png";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${emailFontCss(url)}</style></head>
<body style="margin:0;padding:0;background:#ffffff;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your answers are saved — pick up where you left off.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
  <tr><td align="center">
    <table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;font-family:${SANS}">

      <tr><td style="padding:16px 20px;text-align:center">
        <img src="${img}/icon-clock.png" alt="" width="14" height="14" style="width:14px;height:14px;display:inline-block;vertical-align:-2px;border:0"/>
        <span style="font-family:${SANS};font-size:11px;font-weight:500;line-height:16px;color:${BRAND};text-transform:uppercase">&nbsp; Your answers are saved &mdash; finish whenever you&rsquo;re ready.</span>
      </td></tr>

      <tr><td style="padding:0 12px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND};border-radius:14px">
          <tr><td style="padding:26px 24px 0;text-align:center">
            <img src="${img}/jood-logo.png" alt="JOOD" width="112" style="width:112px;max-width:46%;height:auto;display:inline-block;border:0;margin:0 0 10px"/>
            <p style="margin:0 0 8px;font-size:33px;line-height:38px;color:#ffffff">
              <span style="font-family:${GIL};font-weight:500">You&rsquo;re </span><span style="font-family:${SER};font-style:italic">Almost There</span>
            </p>
            <p style="margin:0 0 16px;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:rgba(255,255,255,.86)">
              ${second
                ? "Your assessment is still waiting &mdash; it only takes a couple of minutes."
                : "You started your assessment but didn&rsquo;t quite finish."}
            </p>
            <a href="${resumeUrl}" style="display:inline-block;font-family:${SANS};background:#ffffff;color:${BRAND};text-decoration:none;padding:11px 20px;border-radius:6px;font-size:13px;font-weight:600">Finish My Assessment</a>
          </td></tr>
          <!-- Artwork sits flush to the hero's bottom edge, as in the design. -->
          <tr><td style="padding:14px 0 0;font-size:0;line-height:0;text-align:center">
            <img src="${img}/assessment-hero.png" alt="Wegovy and Ozempic pens beside a Jood tub" width="420" style="width:420px;max-width:86%;height:auto;display:inline-block;border:0"/>
          </td></tr>
        </table>
      </td></tr>

      <tr><td style="padding:18px 12px 22px">
        <table role="presentation" class="em-card" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7ee;border-radius:14px">
          <tr>
            <td class="card-copy stack" valign="top" style="padding:26px ${clinicianArt ? "8px" : "26px"} 26px 26px">
              <p style="margin:0 0 14px;font-size:24px;line-height:30px;color:${BRAND}">
                <span style="font-family:${GIL};font-weight:700">Good news &mdash; your </span><span style="font-family:${SER};font-style:italic">answers are saved.</span>
              </p>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:${BRAND}">
                ${escapeHtml(firstName)}, you can pick up exactly where you left off.
              </p>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:${BRAND}">
                It only takes a couple of minutes, and our pharmacy team will review it to check the treatment is suitable for you.
              </p>
              <p style="margin:0 0 22px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:${BRAND}">
                No pressure. We&rsquo;re here if you have any questions along the way.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                <td class="btn" style="border-radius:8px;background:${BRAND}">
                  <a href="${resumeUrl}" style="display:block;font-family:${SANS};color:#ffffff;text-decoration:none;padding:12px 18px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Finish My Assessment</a>
                </td>
                <td class="gap" width="12"></td>
                <td class="btn" style="border-radius:8px;background:#ffffff;border:1px solid rgba(20,46,42,.35)">
                  <a href="${supportUrl}" style="display:block;font-family:${SANS};color:${BRAND};text-decoration:none;padding:11px 17px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Talk To Our Team</a>
                </td>
              </tr></table>
            </td>
            ${clinicianArt
              ? `<td class="card-art stack" width="196" valign="bottom" align="right" style="padding:0">
              <img src="${img}/${clinicianArt}" alt="" width="196" style="width:196px;max-width:100%;height:auto;display:block;border:0;border-radius:0 14px 14px 0"/>
            </td>`
              : ""}
          </tr>
        </table>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Hi ${firstName},

You started your JoodLife assessment but didn't quite finish — and your answers are saved.

Pick up exactly where you left off: ${resumeUrl}

It only takes a couple of minutes, and our pharmacy team will review it to check the treatment is suitable for you.

Questions? Talk to our team: ${supportUrl}`;

  await payload.sendEmail({
    to: opts.email,
    subject: second
      ? "Your assessment is still waiting"
      : "You're almost there — finish your assessment",
    html,
    text,
  });
}

/**
 * "Good News — You're All Set" — the pharmacy green-light email.
 *
 * Sent once, the moment a pharmacist marks a patient's suitability check as
 * approved in the Clinical Queue. Objective: deliver the green-light moment and
 * build confidence — the treatment is suitable and the order is being prepared.
 * Matches PHASE-2 onboarding template 2 (dark strip, green "Good News. You're
 * All Set" hero with the pens + Jood tub artwork, cream "we're preparing your
 * order" card with View My Order / Message Our Team, shared pharmacy footer).
 */
export async function sendSuitabilityApprovedEmail(
  payload: Payload,
  opts: { email: string; name?: string | null; orderNumber?: string | null },
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const orderUrl = `${url}/profile`;
  const waLink = "https://wa.me/447756099075";
  const img = `${url}/assets/email`;
  const { GIL, SER, SANS } = EMAIL_FONTS;
  const deliveryArt = "welcome-step3.jpg";
  const orderLine = (opts.orderNumber ?? "").trim()
    ? `<p style="margin:10px 0 0;font-family:${SANS};font-size:13px;font-weight:600;line-height:18px;color:#ffffff">Order <span style="font-weight:700">#${escapeHtml(String(opts.orderNumber).trim())}</span></p>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${emailFontCss(url)}</style></head>
<body style="margin:0;padding:0;background:#ffffff;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Good news &mdash; your treatment is suitable, and your order is on its way.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
  <tr><td align="center">
    <table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;font-family:${SANS}">

      <!-- Strip -->
      <tr><td style="background:#1b3f37;padding:10px 18px;text-align:center">
        <span style="font-family:${SANS};font-size:11px;font-weight:500;line-height:15px;color:#fcfbf8;text-transform:uppercase">You&rsquo;re cleared &mdash; treatment on its way.</span>
      </td></tr>

      <!-- Hero -->
      <tr><td style="padding:12px 12px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND};border-radius:14px">
          <tr><td style="padding:26px 24px 0;text-align:center">
            <img src="${img}/jood-logo.png" alt="JOOD" width="112" style="width:112px;max-width:46%;height:auto;display:inline-block;border:0;margin:0 0 12px"/>
            <p style="margin:0 0 8px;font-size:33px;line-height:38px;color:#ffffff">
              <span style="font-family:${GIL};font-weight:500">Good News. </span><span style="font-family:${SER};font-style:italic">You&rsquo;re All Set</span>
            </p>
            <p style="margin:0 0 4px;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:rgba(255,255,255,.86)">
              Our pharmacy team has reviewed your assessment, and your treatment is suitable for you.
            </p>
            ${orderLine}
          </td></tr>
          <!-- Pens + Jood tub artwork, flush to the hero's bottom edge. -->
          <tr><td style="padding:14px 0 0;font-size:0;line-height:0;text-align:center">
            <img src="${img}/assessment-hero.png" alt="Wegovy and Ozempic pens beside a Jood tub" width="440" style="width:440px;max-width:88%;height:auto;display:inline-block;border:0"/>
          </td></tr>
        </table>
      </td></tr>

      <!-- Preparing your order -->
      <tr><td style="padding:18px 12px 22px">
        <table role="presentation" class="em-card" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7ee;border-radius:14px">
          <tr>
            <td class="card-copy stack" valign="top" style="padding:26px 8px 26px 26px">
              <p style="margin:0 0 14px;font-size:23px;line-height:29px;color:${BRAND}">
                <span style="font-family:${GIL};font-weight:500">We&rsquo;re preparing your order now, and it&rsquo;ll </span><span style="font-family:${SER};font-style:italic">be on its way very soon.</span>
              </p>
              <p style="margin:0 0 12px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:${BRAND}">
                We&rsquo;ll send you a tracking link the moment it&rsquo;s dispatched.
              </p>
              <p style="margin:0 0 22px;font-family:${SANS};font-size:14px;font-weight:400;line-height:20px;color:${BRAND}">
                This is the start of your journey &mdash; and we&rsquo;re with you for all of it. If anything comes up, our team is always one message away.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                <td class="btn" style="border-radius:8px;background:${BRAND}">
                  <a href="${orderUrl}" style="display:block;font-family:${SANS};color:#ffffff;text-decoration:none;padding:12px 18px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">View My Order</a>
                </td>
                <td class="gap" width="12"></td>
                <td class="btn" style="border-radius:8px;background:#ffffff;border:1px solid rgba(20,46,42,.35)">
                  <a href="${waLink}" style="display:block;font-family:${SANS};color:${BRAND};text-decoration:none;padding:11px 17px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Message Our Team</a>
                </td>
              </tr></table>
            </td>
            <td class="card-art stack" width="196" valign="bottom" align="right" style="padding:0">
              <img class="mob-art" src="${img}/${deliveryArt}" alt="" width="196" style="width:196px;max-width:100%;height:auto;display:block;border:0;border-radius:0 14px 14px 0"/>
            </td>
          </tr>
        </table>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Hi ${firstName},

Good news — you're all set. Our pharmacy team has reviewed your assessment, and your treatment is suitable for you.${(opts.orderNumber ?? "").trim() ? `\n\nOrder #${String(opts.orderNumber).trim()}` : ""}

We're preparing your order now, and it'll be on its way very soon — we'll send you a tracking link the moment it's dispatched.

This is the start of your journey, and we're with you for all of it. If anything comes up, our team is always one message away.

View your order: ${orderUrl}
Message our team on WhatsApp: ${waLink}`;

  await payload.sendEmail({
    to: opts.email,
    subject: "Good news — you're all set",
    html,
    text,
  });
}

/**
 * "Your Order Is On Its Way" — the dispatch confirmation email.
 *
 * Sent once, the moment an order is dispatched (DPD label created / tracking
 * number assigned). Objective: confirm dispatch and set delivery expectations.
 * Matches PHASE-2 onboarding template 3 (dark strip, green hero with the
 * circular delivery tracker — Pharmacy → Dispatched → Delivery around a Jood
 * box — and a cream "Discreet Delivery, Clear Next Steps" three-step card with
 * Track My Order / Delivery Questions? Message Us, shared pharmacy footer).
 */
export async function sendDispatchedEmail(
  payload: Payload,
  opts: { email: string; name?: string | null; orderNumber?: string | null; trackingUrl?: string | null },
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const orderUrl = `${url}/profile`;
  const trackUrl = (opts.trackingUrl ?? "").trim() || orderUrl;
  const waLink = "https://wa.me/447756099075";
  const img = `${url}/assets/email`;
  const { GIL, SER, SANS } = EMAIL_FONTS;
  const orderLine = (opts.orderNumber ?? "").trim()
    ? `<p style="margin:8px 0 0;font-family:${SANS};font-size:13px;font-weight:600;line-height:18px;color:#ffffff">Order <span style="font-weight:700">#${escapeHtml(String(opts.orderNumber).trim())}</span></p>`
    : "";

  const step = (n: string, thumb: string, title: string, body: string, last = false) => `
    <tr>
      <td width="84" valign="top" style="width:84px;padding:0 12px ${last ? 0 : 18}px 0;font-size:0;line-height:0">
        <img src="${img}/${thumb}" alt="" width="84" height="84" style="width:84px;height:84px;display:block;border:0;border-radius:6px"/>
      </td>
      <td valign="top" style="padding:0 0 ${last ? 0 : 18}px">
        <img src="${img}/num-${n}.png" alt="${n}" width="20" height="20" style="width:20px;height:20px;display:block;border:0"/>
        <p style="margin:8px 0 4px;font-family:${SANS};font-size:15px;font-weight:600;line-height:20px;color:${BRAND}">${title}</p>
        <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:${BRAND}">${body}</p>
      </td>
    </tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${emailFontCss(url)}</style></head>
<body style="margin:0;padding:0;background:#ffffff;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your treatment has left our pharmacy and is on its way to you.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
  <tr><td align="center">
    <table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;font-family:${SANS}">

      <!-- Strip -->
      <tr><td style="background:#1b3f37;padding:10px 18px;text-align:center">
        <span style="font-family:${SANS};font-size:11px;font-weight:500;line-height:15px;color:#fcfbf8;text-transform:uppercase">Track it every step of the way.</span>
      </td></tr>

      <!-- Hero with delivery tracker -->
      <tr><td style="padding:12px 12px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND};border-radius:14px">
          <tr><td style="padding:26px 24px 0;text-align:center">
            <img src="${img}/jood-logo.png" alt="JOOD" width="112" style="width:112px;max-width:46%;height:auto;display:inline-block;border:0;margin:0 0 12px"/>
            <p style="margin:0 0 8px;font-size:33px;line-height:38px;color:#ffffff">
              <span style="font-family:${GIL};font-weight:500">Your Order Is </span><span style="font-family:${SER};font-style:italic">On Its Way</span>
            </p>
            <p style="margin:0 0 2px;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:rgba(255,255,255,.86)">
              Your treatment has left our pharmacy and is heading to you.
            </p>
            ${orderLine}
          </td></tr>
          <tr><td style="padding:12px 0 0;font-size:0;line-height:0;text-align:center">
            <img src="${img}/dispatch-tracker.png" alt="Delivery progress: pharmacy checked, dispatched and now in transit, delivery arriving soon" width="580" style="width:580px;max-width:100%;height:auto;display:block;border:0;border-radius:0 0 14px 14px"/>
          </td></tr>
        </table>
      </td></tr>

      <!-- Discreet delivery, clear next steps -->
      <tr><td style="padding:18px 12px 22px">
        <table role="presentation" class="em-card" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7ee;border-radius:14px">
          <tr><td style="padding:26px 22px 24px">
            <p style="margin:0 0 20px;font-size:22px;line-height:28px;color:${BRAND};text-align:center">
              <span style="font-family:${GIL};font-weight:500">Discreet Delivery, </span><span style="font-family:${SER};font-style:italic">Clear Next Steps</span>
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${step("01", "confirm-step3.jpg", "Discreet Packaging", "Your order arrives in plain packaging, with nothing on the outside giving anything away.")}
              ${step("02", "dispatch-step-track.jpg", "Track Your Delivery", "Follow your order the whole way using the tracking link below.")}
              ${step("03", "dispatch-step-guide.jpg", "Get Started Confidently", "Once it arrives, we&rsquo;ll send you a simple guide so you feel confident from day one.", true)}
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px auto 0"><tr>
              <td class="btn" style="border-radius:8px;background:${BRAND}">
                <a href="${trackUrl}" style="display:block;font-family:${SANS};color:#ffffff;text-decoration:none;padding:12px 18px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Track My Order</a>
              </td>
              <td class="gap" width="12"></td>
              <td class="btn" style="border-radius:8px;background:#ffffff;border:1px solid rgba(20,46,42,.35)">
                <a href="${waLink}" style="display:block;font-family:${SANS};color:${BRAND};text-decoration:none;padding:11px 16px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Delivery Questions? Message Us</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Hi ${firstName},

Your order is on its way — your treatment has left our pharmacy and is heading to you.${(opts.orderNumber ?? "").trim() ? `\n\nOrder #${String(opts.orderNumber).trim()}` : ""}

Delivery — what to expect:
- Discreet packaging: your order arrives in plain packaging, with nothing on the outside giving anything away.
- Track your delivery: follow your order the whole way using the tracking link.
- Get started confidently: once it arrives, we'll send you a simple guide so you feel confident from day one.

Track your order: ${trackUrl}
Delivery questions? Message us on WhatsApp: ${waLink}`;

  await payload.sendEmail({
    to: opts.email,
    subject: "Your order is on its way",
    html,
    text,
  });
}

/**
 * PHASE-2 ONBOARDING-4 — "How to use your pen", the delivery-day guide.
 *
 * Objective: help patients use their treatment correctly and confidently.
 * Trigger: order delivered (DPD next-day, so the day after dispatch — see
 * /api/cron/treatment-guides). Pen orders only; the Wegovy Pill has its own
 * routine and is not covered here.
 *
 * Layout follows the Figma file (Xh8LkKbTS1e6wnuGu7gN03): strip, hero card
 * with the pen, a 2x2 grid of step tiles, a Quick Tips card with two CTAs,
 * then the shared footer. Everything stacks to one column under 620px.
 */
export async function sendTreatmentGuideEmail(
  payload: Payload,
  opts: { email: string; name?: string | null; orderNumber?: string | null },
): Promise<void> {
  const url = siteUrl();
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const guideUrl = `${url}/support`;
  const waLink = "https://wa.me/447756099075";
  const img = `${url}/assets/email`;
  const { GIL, SER, SANS } = EMAIL_FONTS;
  const orderNo = (opts.orderNumber ?? "").trim();

  // One step tile: photo as the cell background, caption sitting bottom-left
  // on top of it. Fixed 280px square on desktop; the media query lets it go
  // full-width (cover) when the grid stacks.
  const tile = (thumb: string, caption: string) => `
    <td class="tile" width="280" height="280" valign="bottom" background="${img}/${thumb}" style="width:280px;height:280px;background-color:#e4eaed;background-image:url('${img}/${thumb}');background-size:cover;background-position:center;background-repeat:no-repeat;border-radius:10px;padding:0">
      <table role="presentation" class="cap" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="bottom" style="padding:0 16px 16px">
        <p style="margin:0;font-family:${SANS};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-shadow:0 1px 6px rgba(0,0,0,.55)">${caption}</p>
      </td></tr></table>
    </td>`;

  const tip = (title: string, body: string, last = false) => `
    <tr>
      <td width="30" valign="top" style="width:30px;padding:2px 0 ${last ? 0 : 16}px">
        <img src="${img}/guide-tick.png" alt="" width="18" height="18" style="width:18px;height:18px;display:block;border:0"/>
      </td>
      <td valign="top" style="padding:0 0 ${last ? 0 : 16}px">
        <p style="margin:0 0 3px;font-family:${SANS};font-size:15px;font-weight:600;line-height:20px;color:${BRAND}">${title}</p>
        <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:${BRAND}">${body}</p>
      </td>
    </tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<style>${emailFontCss(url)}
    @media only screen and (max-width:620px){
      td.bgcard{background-image:none !important;height:auto !important;padding:0 !important}
      table.meas{width:100% !important}
      table.meas td{padding:30px 20px 0 !important}
      img.mob-art{display:block !important;width:100% !important;max-width:300px !important;max-height:none !important;height:auto !important;margin:18px auto 0 !important;border-radius:0 0 14px 14px}
      td.tile{display:block !important;width:100% !important;height:260px !important;box-sizing:border-box !important;margin:0 0 12px !important}
      td.tile table.cap{height:260px !important}
      td.tile-gap,tr.tile-row-gap{display:none !important}
    }</style></head>
<body style="margin:0;padding:0;background:#ffffff;letter-spacing:0;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your treatment has arrived. Here&rsquo;s a simple guide to help you feel confident every step of the way.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
  <tr><td align="center">
    <table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;font-family:${SANS}">

      <!-- Strip -->
      <tr><td style="background:#1b3f37;padding:10px 18px;text-align:center">
        <span style="font-family:${SANS};font-size:11px;font-weight:500;line-height:15px;color:#fcfbf8;text-transform:uppercase">A simple guide to help you feel confident.</span>
      </td></tr>

      <!-- Hero -->
      <tr><td style="padding:12px 10px 0">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:#132c27;border-radius:14px">
          <tr><td class="bgcard" height="314" valign="top" background="${img}/guide-hero-card.png" style="height:314px;background-color:#132c27;background-image:url('${img}/guide-hero-card-2x.png');background-size:580px 314px;background-repeat:no-repeat;background-position:left top;border-radius:14px;padding:0">
            <table role="presentation" class="meas" width="318" cellpadding="0" cellspacing="0" style="width:318px"><tr><td style="padding:62px 0 0 18px">
              <p style="margin:0;font-family:${GIL};font-size:26px;font-weight:500;line-height:32px;color:#ffffff">How To Use</p>
              <p style="margin:0 0 12px;font-family:${SER};font-style:italic;font-size:40px;line-height:44px;color:#ffffff">Your Pen</p>
              <p style="margin:0;font-family:${SANS};font-size:13px;font-weight:400;line-height:19px;color:rgba(255,255,255,.9)">Your treatment has arrived. Here&rsquo;s a simple guide to help you feel confident every step of the way.</p>
              ${orderNo ? `<p style="margin:10px 0 0;font-family:${SANS};font-size:13px;font-weight:600;line-height:18px;color:#ffffff">Order <span style="font-weight:700">#${escapeHtml(orderNo)}</span></p>` : ""}
            </td></tr></table>
            <img class="mob-art" src="${img}/guide-hero-m.png" alt="" width="260" style="display:none;width:0;max-height:0;overflow:hidden;border:0"/>
          </td></tr>
        </table>
      </td></tr>

      <!-- Step-by-step tiles -->
      <tr><td style="padding:22px 10px 0">
        <p style="margin:0 0 14px;font-size:22px;line-height:28px;color:${BRAND};text-align:center">
          <span style="font-family:${GIL};font-weight:500">Step-by-Step </span><span style="font-family:${SER};font-style:italic;font-weight:400">Using Your Pen</span>
        </p>
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%">
          <tr>
            ${tile("guide-step1.jpg", "1. Check your pen")}
            <td class="tile-gap" width="20" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
            ${tile("guide-step2.jpg", "2. Attach the needle")}
          </tr>
          <tr class="tile-row-gap"><td colspan="3" height="20" style="height:20px;font-size:0;line-height:0">&nbsp;</td></tr>
          <tr>
            ${tile("guide-step3.jpg", "3. Select your dose")}
            <td class="tile-gap" width="20" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
            ${tile("guide-step4.jpg", "4. Inject your dose")}
          </tr>
        </table>
      </td></tr>

      <!-- Quick tips -->
      <tr><td style="padding:22px 10px 22px">
        <table role="presentation" class="em-card" width="580" cellpadding="0" cellspacing="0" style="width:580px;max-width:100%;background:#f4f7ee;border-radius:14px">
          <tr><td style="padding:26px 22px 24px">
            <p style="margin:0 0 18px;font-size:22px;line-height:28px;color:${BRAND}">
              <span style="font-family:${GIL};font-weight:500">Quick Tips For </span><span style="font-family:${SER};font-style:italic;font-weight:400">Success</span>
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${tip("Stay consistent", "Take your dose on the same day each week.")}
              ${tip("Store correctly", "Keep your pens in the fridge. Do not freeze.")}
              ${tip("We&rsquo;re here to help", "Reach out anytime for support or guidance.", true)}
            </table>
            <p style="margin:18px 0 0;padding:12px 14px;background:#ffffff;border-radius:8px;font-family:${SANS};font-size:13px;line-height:19px;color:${BRAND}">If anything feels unclear, don&rsquo;t guess: just message our team and we&rsquo;ll talk you through it.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px auto 0"><tr>
              <td class="btn" style="border-radius:8px;background:${BRAND}">
                <a href="${guideUrl}" style="display:block;font-family:${SANS};color:#ffffff;text-decoration:none;padding:12px 22px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Full Step-By-Step Guide</a>
              </td>
              <td class="gap" width="12"></td>
              <td class="btn" style="border-radius:8px;background:#ffffff;border:1px solid rgba(20,46,42,.35)">
                <a href="${waLink}" style="display:block;font-family:${SANS};color:${BRAND};text-decoration:none;padding:11px 20px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap">Need Help? Talk To Us</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      ${emailFooterHtml(url)}
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = `Hi ${firstName},

How to use your pen — your treatment has arrived. Here's a simple guide to help you feel confident every step of the way.${orderNo ? `\n\nOrder #${orderNo}` : ""}

Step-by-step:
1. Check your pen
2. Attach the needle
3. Select your dose
4. Inject your dose

Quick tips for success:
- Stay consistent: take your dose on the same day each week.
- Store correctly: keep your pens in the fridge. Do not freeze.
- We're here to help: reach out anytime for support or guidance.

If anything feels unclear, don't guess: just message our team and we'll talk you through it.

Full step-by-step guide: ${guideUrl}
Need help? Talk to us on WhatsApp: ${waLink}`;

  await payload.sendEmail({
    to: opts.email,
    subject: "How to use & store your pen",
    html,
    text,
  });
}

/**
 * Order cancelled / refunded — sent when staff cancel an order or refund it
 * from the admin dashboard. Two messages go out:
 *   - the customer: what happened, and (if refunded) how long the money takes;
 *   - the team (ORDER_NOTIFY_EMAIL): who cancelled it and a link to the order,
 *     so a cancellation never silently vanishes from view.
 * Fire-and-forget by callers; never throws.
 */
export async function sendOrderCancelledEmail(
  payload: Payload,
  opts: {
    email: string | null | undefined;
    name?: string | null;
    orderNumber: string;
    orderId?: number | string | null;
    total?: number | null;
    refunded: boolean;
    viaStripe?: boolean;
    items?: Array<{ title?: unknown; dose?: unknown; quantity?: unknown }> | null;
    /** Staff member who did it (email), for the team notification. */
    actor?: string | null;
  },
): Promise<void> {
  const url = siteUrl();
  const waLink = "https://wa.me/447756099075";
  const gbp = (n: number) =>
    new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const total = Number(opts.total ?? 0) || 0;
  const items = Array.isArray(opts.items) ? opts.items : [];
  const itemLines = items
    .map((it) => {
      const t = String(it?.title ?? "Item");
      const d = it?.dose ? ` (${String(it.dose)})` : "";
      const q = Math.max(1, Number(it?.quantity) || 1);
      return `${t}${d} × ${q}`;
    })
    .filter(Boolean);
  const itemsHtml = itemLines.length
    ? `<ul style="margin:0 0 16px;padding:0 0 0 18px;font-size:14px;line-height:22px;color:${BRAND}">${itemLines
        .map((l) => `<li>${escapeHtml(l)}</li>`)
        .join("")}</ul>`
    : "";

  // Customer
  const email = String(opts.email ?? "").trim();
  if (email) {
    const refundPara = opts.refunded
      ? `<p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
           ${total > 0 ? `We&rsquo;ve refunded <strong>${gbp(total)}</strong> to your original payment method.` : "Any payment taken has been refunded to your original payment method."}
           Refunds usually show on your statement within 5&ndash;10 working days, depending on your bank.
         </p>`
      : `<p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">No further payment will be taken for this order.</p>`;
    const html = emailShell(
      `<h1 style="font-size:22px;margin:0 0 10px;color:${BRAND}">Your order ${escapeHtml(opts.orderNumber)} has been cancelled</h1>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">Hi ${escapeHtml(firstName)},</p>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
         We&rsquo;re writing to confirm that order <strong>#${escapeHtml(opts.orderNumber)}</strong> has been cancelled${opts.refunded ? " and refunded" : ""}.
       </p>
       ${itemsHtml}
       ${refundPara}
       <p style="font-size:14px;line-height:22px;margin:0 0 18px;color:${BRAND}">
         If you weren&rsquo;t expecting this, or you&rsquo;d like to place a new order, just reply to this email or message our team on WhatsApp and we&rsquo;ll sort it straight away.
       </p>
       ${btn(waLink, "Message Our Team on WhatsApp")}`,
      { preheader: `Order ${opts.orderNumber} has been cancelled${opts.refunded ? " and refunded" : ""}.` },
    );
    const text = `Hi ${firstName},

Your order #${opts.orderNumber} has been cancelled${opts.refunded ? " and refunded" : ""}.
${itemLines.length ? "\n" + itemLines.map((l) => `- ${l}`).join("\n") + "\n" : ""}
${
  opts.refunded
    ? `${total > 0 ? `We've refunded ${gbp(total)} to your original payment method. ` : "Any payment taken has been refunded. "}Refunds usually show within 5-10 working days, depending on your bank.`
    : "No further payment will be taken for this order."
}

If you weren't expecting this, or you'd like to place a new order, reply to this email or message us on WhatsApp: ${waLink}`;
    try {
      await payload.sendEmail({
        to: email,
        subject: `Order ${opts.orderNumber} cancelled${opts.refunded ? " — refund on its way" : ""}`,
        html,
        text,
      });
    } catch (e) {
      payload.logger?.error?.({ msg: "Order cancelled email (customer) failed", e });
    }
  }

  // Team
  const adminTo = (
    process.env.ORDER_NOTIFY_EMAIL ||
    process.env.SEED_ADMIN_EMAIL ||
    "hello@joodlife.com"
  ).trim();
  if (adminTo) {
    const orderLink = opts.orderId != null ? `${url}/admin-tools/orders/${opts.orderId}` : `${url}/admin-tools/data-browser?type=orders`;
    const what = opts.refunded
      ? `refunded in full${opts.viaStripe ? " via Stripe" : ""} and cancelled`
      : "cancelled";
    const adminHtml = emailShell(
      `<h1 style="font-size:20px;margin:0 0 8px;color:${BRAND}">Order ${escapeHtml(opts.orderNumber)} ${escapeHtml(what)}</h1>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
         <strong>${escapeHtml(opts.name || "Customer")}</strong>${email ? ` (${escapeHtml(email)})` : ""}
         &middot; ${gbp(total)}${opts.actor ? `<br/>By ${escapeHtml(opts.actor)}` : ""}
       </p>
       ${itemsHtml}
       <p style="font-size:13px;line-height:20px;margin:0 0 18px;color:${BRAND}">The order stays on record under Orders &rarr; <strong>Cancelled</strong>. The customer has been emailed.</p>
       ${btn(orderLink, "Open Order")}`,
      { preheader: `Order ${opts.orderNumber} ${what}` },
    );
    const adminText = `Order ${opts.orderNumber} ${what}
Customer: ${opts.name || "Customer"}${email ? ` (${email})` : ""}
Total: ${gbp(total)}${opts.actor ? `\nBy: ${opts.actor}` : ""}
${itemLines.map((l) => `- ${l}`).join("\n")}
Order: ${orderLink}`;
    try {
      await payload.sendEmail({
        to: adminTo,
        subject: `Order ${opts.orderNumber} ${what} — ${gbp(total)}`,
        html: adminHtml,
        text: adminText,
      });
    } catch (e) {
      payload.logger?.error?.({ msg: "Order cancelled email (team) failed", e });
    }
  }
}

/**
 * A PARTIAL refund on an order that otherwise goes ahead (e.g. 1 of 2 pens).
 *   - the customer: how much was refunded, for what, and that the rest of
 *     the order is unaffected;
 *   - the team (ORDER_NOTIFY_EMAIL): who refunded what, with a link.
 * Fire-and-forget by callers; never throws.
 */
export async function sendOrderPartialRefundEmail(
  payload: Payload,
  opts: {
    email: string | null | undefined;
    name?: string | null;
    orderNumber: string;
    orderId?: number | string | null;
    /** GBP refunded by this refund. */
    amount: number;
    /** GBP refunded on the order so far, this refund included. */
    refundedSoFar: number;
    orderTotal: number;
    items?: Array<{ title?: unknown; dose?: unknown; quantity?: unknown }> | null;
    reason?: string | null;
    actor?: string | null;
  },
): Promise<void> {
  const url = siteUrl();
  const waLink = "https://wa.me/447756099075";
  const gbp = (n: number) =>
    new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);
  const firstName = String(opts.name ?? "").trim().split(/\s+/)[0] || "there";
  const amount = Number(opts.amount) || 0;
  const itemLines = (Array.isArray(opts.items) ? opts.items : [])
    .map((it) => {
      const t = String(it?.title ?? "Item");
      const d = it?.dose ? ` (${String(it.dose)})` : "";
      const q = Math.max(1, Number(it?.quantity) || 1);
      return `${t}${d} × ${q}`;
    })
    .filter(Boolean);
  const itemsHtml = itemLines.length
    ? `<ul style="margin:0 0 16px;padding:0 0 0 18px;font-size:14px;line-height:22px;color:${BRAND}">${itemLines
        .map((l) => `<li>${escapeHtml(l)}</li>`)
        .join("")}</ul>`
    : "";

  // Customer
  const email = String(opts.email ?? "").trim();
  if (email) {
    const html = emailShell(
      `<h1 style="font-size:22px;margin:0 0 10px;color:${BRAND}">We&rsquo;ve refunded ${gbp(amount)} on order ${escapeHtml(opts.orderNumber)}</h1>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">Hi ${escapeHtml(firstName)},</p>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
         We&rsquo;ve refunded <strong>${gbp(amount)}</strong> to your original payment method for order <strong>#${escapeHtml(opts.orderNumber)}</strong>${itemLines.length ? " for:" : "."}
       </p>
       ${itemsHtml}
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
         The rest of your order is not affected. Refunds usually show on your statement within 5&ndash;10 working days, depending on your bank.
       </p>
       <p style="font-size:14px;line-height:22px;margin:0 0 18px;color:${BRAND}">
         Any questions? Just reply to this email or message our team on WhatsApp.
       </p>
       ${btn(waLink, "Message Our Team on WhatsApp")}`,
      { preheader: `${gbp(amount)} refunded on order ${opts.orderNumber}.` },
    );
    const text = `Hi ${firstName},

We've refunded ${gbp(amount)} to your original payment method for order #${opts.orderNumber}${itemLines.length ? " for:\n" + itemLines.map((l) => `- ${l}`).join("\n") : "."}

The rest of your order is not affected. Refunds usually show within 5-10 working days, depending on your bank.

Any questions? Reply to this email or message us on WhatsApp: ${waLink}`;
    try {
      await payload.sendEmail({
        to: email,
        subject: `${gbp(amount)} refunded on order ${opts.orderNumber}`,
        html,
        text,
      });
    } catch (e) {
      payload.logger?.error?.({ msg: "Partial refund email (customer) failed", e });
    }
  }

  // Team
  const adminTo = (
    process.env.ORDER_NOTIFY_EMAIL ||
    process.env.SEED_ADMIN_EMAIL ||
    "hello@joodlife.com"
  ).trim();
  if (adminTo) {
    const orderLink = opts.orderId != null ? `${url}/admin-tools/orders/${opts.orderId}` : `${url}/admin-tools/data-browser?type=orders`;
    const soFar = `${gbp(opts.refundedSoFar)} of ${gbp(opts.orderTotal)} refunded so far`;
    const adminHtml = emailShell(
      `<h1 style="font-size:20px;margin:0 0 8px;color:${BRAND}">Order ${escapeHtml(opts.orderNumber)}: ${gbp(amount)} partially refunded</h1>
       <p style="font-size:14px;line-height:22px;margin:0 0 14px;color:${BRAND}">
         <strong>${escapeHtml(opts.name || "Customer")}</strong>${email ? ` (${escapeHtml(email)})` : ""}
         &middot; ${escapeHtml(soFar)}${opts.actor ? `<br/>By ${escapeHtml(opts.actor)}` : ""}${opts.reason ? `<br/>Reason: ${escapeHtml(opts.reason)}` : ""}
       </p>
       ${itemsHtml}
       <p style="font-size:13px;line-height:20px;margin:0 0 18px;color:${BRAND}">The order is still active. The customer has been emailed.</p>
       ${btn(orderLink, "Open Order")}`,
      { preheader: `Order ${opts.orderNumber}: ${gbp(amount)} partially refunded` },
    );
    const adminText = `Order ${opts.orderNumber}: ${gbp(amount)} partially refunded
Customer: ${opts.name || "Customer"}${email ? ` (${email})` : ""}
${soFar}${opts.actor ? `\nBy: ${opts.actor}` : ""}${opts.reason ? `\nReason: ${opts.reason}` : ""}
${itemLines.map((l) => `- ${l}`).join("\n")}
Order: ${orderLink}`;
    try {
      await payload.sendEmail({
        to: adminTo,
        subject: `Order ${opts.orderNumber} partially refunded — ${gbp(amount)}`,
        html: adminHtml,
        text: adminText,
      });
    } catch (e) {
      payload.logger?.error?.({ msg: "Partial refund email (team) failed", e });
    }
  }
}

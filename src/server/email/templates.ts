import { type CalendarDate, formatDate } from "@/domain/dates";
import { type Cents, formatUSD } from "@/domain/money";

export interface EmailContext {
  businessName: string;
  contactName: string;
  policyNumber: string;
  /** The customer's own address (fictional in the demo); stated in every email. */
  intendedTo: string;
}

export interface Email {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One block of an email: plain paragraph, or a list of label/amount rows. */
type Block = { p: string } | { rows: { label: string; cents: Cents; note?: string }[]; total?: { label: string; cents: Cents } };

function render(ctx: EmailContext, subject: string, blocks: Block[]): Email {
  const footer = `This is a demo email from Policyline (Stripe and Resend in test mode). It was meant for ${ctx.intendedTo}.`;
  const text = [
    `Hi ${ctx.contactName},`,
    ...blocks.map((b) =>
      "p" in b
        ? b.p
        : [...b.rows.map((r) => `- ${r.label}: ${formatUSD(r.cents)}${r.note ? `\n  ${r.note}` : ""}`), ...(b.total ? [`${b.total.label}: ${formatUSD(b.total.cents)}`] : [])].join("\n"),
    ),
    `Policy ${ctx.policyNumber} · ${ctx.businessName}`,
    footer,
  ].join("\n\n");

  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#313131;max-width:560px">
<p style="font-size:20px;font-weight:600;margin:0 0 16px">${esc(subject)}</p>
<p>Hi ${esc(ctx.contactName)},</p>
${blocks
  .map((b) =>
    "p" in b
      ? `<p>${esc(b.p)}</p>`
      : `<table style="width:100%;border-collapse:collapse;margin:8px 0">${b.rows
          .map(
            (r) =>
              `<tr><td style="padding:6px 0;border-bottom:1px solid #ececec">${esc(r.label)}${r.note ? `<br><span style="color:#777;font-size:12px">${esc(r.note)}</span>` : ""}</td><td style="padding:6px 0;border-bottom:1px solid #ececec;text-align:right">${formatUSD(r.cents)}</td></tr>`,
          )
          .join("")}${b.total ? `<tr><td style="padding:8px 0"><strong>${esc(b.total.label)}</strong></td><td style="padding:8px 0;text-align:right"><strong>${formatUSD(b.total.cents)}</strong></td></tr>` : ""}</table>`,
  )
  .join("\n")}
<p style="color:#777;font-size:12px;margin-top:24px">Policy ${esc(ctx.policyNumber)} · ${esc(ctx.businessName)}<br>${esc(footer)}</p>
</div>`;
  return { subject, text, html };
}

function balanceLine(balanceAfterCents: Cents): string {
  if (balanceAfterCents > 0) return `Amount due now: ${formatUSD(balanceAfterCents)}. You can pay it from the Billing page.`;
  if (balanceAfterCents < 0) return `You now have a ${formatUSD(-balanceAfterCents)} credit.`;
  return "You're all paid up.";
}

export function policyIssued(a: { ctx: EmailContext; startOn: CalendarDate; endOn: CalendarDate; lines: { name: string; cents: Cents; calc: string }[]; totalCents: Cents }): Email {
  return render(a.ctx, `Your policy ${a.ctx.policyNumber} is active`, [
    { p: `Your Commercial General Liability policy runs ${formatDate(a.startOn)} → ${formatDate(a.endOn)}. Here's how the premium was calculated:` },
    { rows: a.lines.map((l) => ({ label: l.name, cents: l.cents, note: l.calc })), total: { label: "Total due", cents: a.totalCents } },
    { p: `Total due: ${formatUSD(a.totalCents)}. You can pay it from the Billing page.` },
  ]);
}

export function endorsementAdded(a: { ctx: EmailContext; coverageName: string; effectiveOn: CalendarDate; chargeCents: Cents; calc: string; balanceAfterCents: Cents }): Email {
  return render(a.ctx, `${a.coverageName} added to your policy`, [
    { p: `We added ${a.coverageName} to your policy from ${formatDate(a.effectiveOn)}. You're charged only from that date to the end of the policy:` },
    { rows: [{ label: a.coverageName, cents: a.chargeCents, note: a.calc }] },
    { p: balanceLine(a.balanceAfterCents) },
  ]);
}

export function dateCorrected(a: {
  ctx: EmailContext;
  coverageName: string;
  sentence: string;
  oldEffectiveOn: CalendarDate;
  newEffectiveOn: CalendarDate;
  oldChargeCents: Cents;
  newChargeCents: Cents;
  reason: string;
  balanceAfterCents: Cents;
}): Email {
  return render(a.ctx, `We corrected your ${a.coverageName} start date`, [
    { p: a.sentence },
    { p: `Before: from ${formatDate(a.oldEffectiveOn)} — ${formatUSD(a.oldChargeCents)}\nNow: from ${formatDate(a.newEffectiveOn)} — ${formatUSD(a.newChargeCents)}` },
    { p: `Reason: ${a.reason}` },
    { p: "Your statement keeps the original charge and shows the correction next to it." },
    { p: balanceLine(a.balanceAfterCents) },
  ]);
}

export function endorsementRemoved(a: { ctx: EmailContext; coverageName: string; reversedCents: Cents; reason: string; balanceAfterCents: Cents }): Email {
  return render(a.ctx, `${a.coverageName} removed from your policy`, [
    { p: `We removed ${a.coverageName}, which was added by mistake. Its ${formatUSD(a.reversedCents)} charge was reversed.` },
    { p: `Reason: ${a.reason}` },
    { p: balanceLine(a.balanceAfterCents) },
  ]);
}

export function paymentReceived(a: { ctx: EmailContext; amountCents: Cents; method: "card" | "bank"; reference: string; balanceAfterCents: Cents }): Email {
  return render(a.ctx, `Payment received: ${formatUSD(a.amountCents)}`, [
    { p: `Thanks — we received ${formatUSD(a.amountCents)} ${a.method === "card" ? "by card" : "by bank transfer"}. Stripe reference: ${a.reference}.` },
    { p: balanceLine(a.balanceAfterCents) },
  ]);
}

export function refundSent(a: { ctx: EmailContext; amountCents: Cents; reference: string }): Email {
  return render(a.ctx, `Refund on its way: ${formatUSD(a.amountCents)}`, [
    { p: `We refunded ${formatUSD(a.amountCents)} to the card or account you paid with. Stripe reference: ${a.reference}. Refunds usually appear within 5–10 business days.` },
  ]);
}

export function policyCancelled(a: { ctx: EmailContext; cancelOn: CalendarDate; sentence: string; totalCreditCents: Cents }): Email {
  return render(a.ctx, `Your policy ${a.ctx.policyNumber} was cancelled`, [
    { p: a.sentence },
    { p: `You were covered until ${formatDate(a.cancelOn)}. You only pay for the days you were covered (pro-rata), so ${formatUSD(a.totalCreditCents)} of unearned premium came off your bill.` },
  ]);
}

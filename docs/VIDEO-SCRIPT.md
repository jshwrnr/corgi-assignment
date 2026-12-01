# Video script (≤ 5 minutes)

Record at 1280×800 or larger. Before recording: Settings → **Reset demo** (clock goes to Nov 22, 2026). Keep a second browser window for policyholders (password `demo-owner-2026`).

| Time | Show | Say (roughly) |
| --- | --- | --- |
| 0:00–0:20 | Login page → broker | "Corgi Assignment: brokers issue and change commercial liability policies; customers see and pay every charge. Stripe and Resend are live in test mode." |
| 0:20–0:50 | Policies → **New policy** for Brightside or a new customer, add Cyber, show the live premium preview, issue | "Premium is daily pro-rata from the start date. Each line shows its formula." |
| 0:50–1:30 | Second window as **Brightside** (`owner@brightside.test`, $1,800 due after a declined card) → Billing → **Pay** → Stripe Checkout (USD) → card `4242…` → back: "confirmed", statement row "Payment — card", Paid badge | "Pending, paid or failed comes from Stripe's signed webhooks. Only paid money touches the balance." Optional: show a declined card `4000 0000 0000 0002` → Failed with Stripe's reason. |
| 1:30–2:45 | **The debrief:** broker → Maple & Rye (paid Oct 1 and Nov 1, clock Nov 22) → Cyber ⋯ → Fix effective date → Oct 25 + reason | "The original charge never changes. We reverse it and charge again from the right date: $1,098.08 → $1,121.10, net +$23.02. And this is exactly what the customer will read." Change the date to Nov 8 to show it becomes a $23.01 credit, then back to Oct 25 and confirm. |
| 2:45–3:30 | View as customer → Billing: amount due $23.02, "Why this amount", grouped "Start date corrected" (open a row: formula + source) | "Every number traces to an action and, for money, a Stripe record." |
| 3:30–4:15 | Broker → Brightside (just paid with a real test card) → **Cancel policy** from e.g. Apr 1, 2027: per-coverage unearned days, refund sent through Stripe; statement shows credits and the refund. (Harbor Point shows a finished one.) | "Cancellation is pro-rata on unearned days; anything paid beyond what was earned is refunded through Stripe." |
| 4:15–4:50 | Integrations page (Stripe + Resend events) → Documents tab → an email in the inbox | "Evidence: every webhook and email is logged with its id. Emails go to one demo inbox because customers are fictional." |
| 4:50–5:00 | — | "What I'd build next: installments, rewriting a wrong start date, renewals. Thanks!" |

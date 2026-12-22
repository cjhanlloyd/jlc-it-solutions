/// <reference types="@cloudflare/workers-types" />
// "How was your event?" emails: once per customer, 2 to 30 days after an invitation's event, unless they already reviewed.
import { sendSmtpEmail } from './email';
import { occasionOf } from '../shared/occasions';

type Send = typeof sendSmtpEmail;
const day = (now: Date, offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

export async function sendReviewRequests(db: D1Database, request: Request, now: Date, send: Send = sendSmtpEmail): Promise<number> {
  const smtp: any = await db.prepare("SELECT * FROM smtp_settings WHERE id = 'default'").first();
  if (!smtp?.enabled) return 0; // nothing is marked, so the requests go out once email is switched on
  const { results } = await db.prepare(
    `SELECT o.id, o.reference, o.customer_email, d.product_type FROM orders o
     JOIN invitations i ON i.id = o.product_id JOIN products_designs d ON d.id = i.design_id
     WHERE o.status = 'delivered' AND o.review_requested_at IS NULL AND d.product_type != 'promo_page'
       AND i.event_date BETWEEN ? AND ?
       AND NOT EXISTS (SELECT 1 FROM reviews r WHERE lower(r.customer_email) = lower(o.customer_email))
       AND NOT EXISTS (SELECT 1 FROM orders o2 WHERE lower(o2.customer_email) = lower(o.customer_email) AND o2.review_requested_at IS NOT NULL)
     ORDER BY o.id LIMIT 20`,
  ).bind(day(now, -30), day(now, -2)).all<any>();
  const origin = new URL(request.url).origin;
  const asked = new Set<string>();
  let sent = 0;
  for (const o of results || []) {
    const email = String(o.customer_email).toLowerCase();
    if (asked.has(email)) continue; // one customer, two orders in this batch: one email
    asked.add(email);
    // Claim the row first, so two admin tabs opening at once never send twice
    const claim = await db.prepare('UPDATE orders SET review_requested_at = ? WHERE id = ? AND review_requested_at IS NULL').bind(now.toISOString(), o.id).run();
    if (!claim.meta?.changes) continue;
    const occasion = occasionOf(o.product_type)?.noun ?? 'celebration';
    try {
      await send(db, smtp, {
        to: o.customer_email,
        subject: 'How was your celebration?',
        body: [
          `Thank you for choosing JLC Solutions for your ${occasion}! We hope the day was wonderful.`,
          '',
          'Would you take a minute to tell others how your invitation went? Your review helps other families find us.',
          '',
          `Leave a review: ${origin}/account`,
          'Sign in with this email address, then use the "Your review" card.',
          `Order reference: ${o.reference}`,
        ].join('\n'),
      }, request);
      sent++;
    } catch (e) {
      console.error(`Review request for order ${o.id} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return sent;
}

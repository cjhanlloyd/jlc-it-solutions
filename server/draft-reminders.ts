/// <reference types="@cloudflare/workers-types" />
// "Your draft is still saved" emails: one per draft, to the address the customer asked us to email,
// a day after their last change, unless it was ordered. The link is kept sealed only until this email goes out.
import { sendSmtpEmail } from './email';

type Send = typeof sendSmtpEmail;
const DAY = 86_400_000;
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:draft-link`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealLink(token: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(secret), new TextEncoder().encode(token)));
  return `${toB64(iv)}.${toB64(ct)}`;
}

export async function openLink(sealed: string, secret: string): Promise<string | null> {
  try {
    const [iv, ct] = sealed.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, await key(secret), fromB64(ct)));
  } catch {
    return null; // wrong secret or damaged value
  }
}

export async function sendDraftReminders(db: D1Database, request: Request, now: Date, secret: string | undefined, send: Send = sendSmtpEmail): Promise<number> {
  if (!secret) return 0;
  const smtp: any = await db.prepare("SELECT * FROM smtp_settings WHERE id = 'default'").first();
  if (!smtp?.enabled) return 0; // nothing is marked, so reminders go out once email is switched on
  const { results } = await db.prepare(
    `SELECT id, draft_email, draft_link_sealed, updated_at FROM invitations i
     WHERE status = 'draft' AND draft_link_sealed IS NOT NULL AND draft_reminded_at IS NULL AND updated_at < ?
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.product_id = i.id AND o.status != 'cancelled')
     ORDER BY id LIMIT 20`,
  ).bind(new Date(now.getTime() - DAY).toISOString()).all<any>();
  const origin = new URL(request.url).origin;
  let sent = 0;
  for (const inv of results || []) {
    const token = await openLink(inv.draft_link_sealed, secret);
    // Claim the row first, so two admin tabs opening at once never send twice; the sealed link goes with it
    const claim = await db.prepare('UPDATE invitations SET draft_reminded_at = ?, draft_link_sealed = NULL WHERE id = ? AND draft_reminded_at IS NULL')
      .bind(now.toISOString(), inv.id).run();
    if (!claim.meta?.changes || !token) continue;
    const keptUntil = new Date(Date.parse(inv.updated_at) + 14 * DAY).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', timeZone: 'Asia/Manila' });
    try {
      // No "invitation" in the subject: the HTML builder would label the button "Verify & Set Password".
      await send(db, smtp, {
        to: inv.draft_email,
        subject: 'Your draft is still saved',
        body: [
          'You started a design with JLC Solutions, and everything you added is still saved.',
          'Finish it when you are ready: your guests get one link with RSVP, a map and a countdown.',
          '',
          `Continue your invitation: ${origin}/edit#${token}`,
          `Draft kept until: ${keptUntil}, unless you make more changes`,
          '',
          'Questions? Message us on Messenger: m.me/jlcitsolutions',
        ].join('\n'),
      }, request);
      sent++;
    } catch (e) {
      // Nothing was sent, so put it back for the next run
      await db.prepare('UPDATE invitations SET draft_reminded_at = NULL, draft_link_sealed = ? WHERE id = ?').bind(inv.draft_link_sealed, inv.id).run();
      console.error(`Draft reminder for invitation ${inv.id} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return sent;
}

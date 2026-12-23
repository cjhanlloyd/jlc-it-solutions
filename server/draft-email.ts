/// <reference types="@cloudflare/workers-types" />
// "Email me a link": sends a draft's own edit link to the address the customer types. One per draft per 10 minutes.
import { EMAIL_RE, sendSmtpEmail } from './email';
import { sealLink } from './draft-reminders';

const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function sendDraftEmail(db: D1Database, request: Request, inv: any, secret?: string): Promise<Response> {
  if (inv.stage !== 'draft') return json({ error: 'This invitation is no longer a draft.' }, 409);
  const body: any = (await request.json().catch(() => null)) || {};
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
  const smtp: any = await db.prepare("SELECT * FROM smtp_settings WHERE id = 'default'").first();
  if (!smtp?.enabled) return json({ error: 'Email is not available right now. Please bookmark this page instead.' }, 409);

  // Claimed before sending, so two quick requests cannot both send
  const now = Date.now();
  const { meta } = await db.prepare('UPDATE invitations SET draft_email = ?, draft_emailed_at = ? WHERE id = ? AND (draft_emailed_at IS NULL OR draft_emailed_at <= ?)')
    .bind(email, new Date(now).toISOString(), inv.id, new Date(now - 10 * 60 * 1000).toISOString()).run();
  if (!meta.changes) return json({ error: 'We just sent a link. Please wait 10 minutes before asking for another.' }, 429);
  const origin = new URL(request.url).origin;
  try {
    // No "invitation" in the subject: the HTML builder would label the button "Verify & Set Password".
    // Two "Key: value" lines keep the URL visible in the HTML email.
    await sendSmtpEmail(db, smtp, {
      to: email, subject: 'Continue your draft',
      body: ['Your draft is saved. Use this link to continue where you left off, and keep it private.', '',
        `Continue your invitation: ${origin}/edit#${request.headers.get('X-Manage-Token')}`,
        'Draft kept for: 14 days after your last change'].join('\n'),
    }, request);
  } catch (e) {
    // Nothing was sent, so let them retry right away
    await db.prepare('UPDATE invitations SET draft_emailed_at = ? WHERE id = ?').bind(inv.draft_emailed_at ?? null, inv.id).run();
    throw e;
  }
  // Kept sealed for the one "still saved" reminder (server/draft-reminders.ts), which clears it
  if (secret) await db.prepare('UPDATE invitations SET draft_link_sealed = ? WHERE id = ?').bind(await sealLink(request.headers.get('X-Manage-Token') ?? '', secret), inv.id).run();
  return json({ ok: true });
}

import { Bad, LIMITS, isoDate, obj, str, time, type Result } from '../invitation-fields.ts';
import { validatePaymentMethods, type GiftMethod } from '../extras.ts';
import { isSafeLink } from '../links.ts';
import { longDate } from './card.ts';
import type { Occasion } from './index.ts';

export const PROMO_CTAS = ['order', 'reserve', 'shop', 'inquire', 'contact', 'discover', 'claim'] as const;
export const PROMO_FULFILMENT = ['delivery', 'pickup'] as const;
const MESSENGER_HOSTS = ['m.me', 'www.messenger.com', 'messenger.com', 'facebook.com', 'www.facebook.com'];
const SOCIALS = ['facebook', 'instagram', 'tiktok', 'website'] as const;

export type PromoDetails = {
  businessName: string; headline: string; eventDate: string; cta: typeof PROMO_CTAS[number];
  fulfilment: (typeof PROMO_FULFILMENT[number])[]; askDate: boolean;
  message?: string; eventTime?: string; phone?: string; messengerUrl?: string; address?: string; mapUrl?: string;
  socials?: Partial<Record<typeof SOCIALS[number], string>>;
  promoCode?: { code: string; percentOff: number; maxUses?: number };
  pay?: GiftMethod[];
};

const fail = (m: string): never => { throw new Bad(m); };
const httpsLink = (v: unknown, label: string, max: number): string => {
  const s = str(v, label, max);
  if (s && !(s.startsWith('https://') && isSafeLink(s))) fail(`${label} must be a secure https link`);
  return s;
};

function validateDetails(input: unknown): Result<'details', PromoDetails> {
  try {
    const i = obj(input, 'Details');
    const cta = i.cta == null || i.cta === '' ? 'order' : i.cta;
    if (!(PROMO_CTAS as readonly unknown[]).includes(cta)) fail('Button must be one of: ' + PROMO_CTAS.join(', '));
    const f = i.fulfilment ?? [];
    if (!Array.isArray(f) || f.some((x) => !(PROMO_FULFILMENT as readonly unknown[]).includes(x))) fail('Fulfilment must be delivery, pickup or both');
    const fulfilment = PROMO_FULFILMENT.filter((x) => (f as unknown[]).includes(x));
    if (!fulfilment.length) fail('Choose delivery, pickup or both'); // normal products are always ordered for one of them
    if (i.askDate != null && typeof i.askDate !== 'boolean') fail('Ask for a date must be true or false');
    const d: PromoDetails = {
      businessName: str(i.businessName, 'Business name', LIMITS.name, true), headline: str(i.headline, 'Headline', LIMITS.name, true),
      eventDate: isoDate(i.eventDate, 'Promo end date', true), cta: cta as PromoDetails['cta'], fulfilment, askDate: i.askDate === true,
    };
    const opt = {
      message: str(i.message, 'Message', LIMITS.message), eventTime: time(i.eventTime, 'Ends at'), phone: str(i.phone, 'Phone', 20),
      address: str(i.address, 'Address', LIMITS.address), mapUrl: httpsLink(i.mapUrl, 'Map link', LIMITS.mapUrl),
    };
    for (const [k, v] of Object.entries(opt)) if (v) (d as Record<string, unknown>)[k] = v;
    const m = httpsLink(i.messengerUrl, 'Messenger link', LIMITS.mapUrl);
    if (m && !MESSENGER_HOSTS.includes(new URL(m).hostname.toLowerCase())) fail('Messenger link must be a Messenger or Facebook link');
    if (m) d.messengerUrl = m;
    if (i.socials != null) {
      const s = obj(i.socials, 'Social links');
      const socials: PromoDetails['socials'] = {};
      for (const k of SOCIALS) { const v = httpsLink(s[k], `${k[0].toUpperCase()}${k.slice(1)} link`, LIMITS.mapUrl); if (v) socials[k] = v; }
      if (Object.keys(socials).length) d.socials = socials;
    }
    if (i.promoCode != null) {
      const p = obj(i.promoCode, 'Promo code');
      const code = str(p.code, 'Promo code', 20, true).toUpperCase();
      if (!/^[A-Z0-9]{3,20}$/.test(code)) fail('Promo code must be 3 to 20 letters or numbers');
      const pct = p.percentOff;
      if (typeof pct !== 'number' || !Number.isInteger(pct) || pct < 1 || pct > 90) return fail('Discount must be a whole number from 1 to 90 percent');
      d.promoCode = { code, percentOff: pct };
      const max = p.maxUses;
      if (max != null) {
        if (typeof max !== 'number' || !Number.isInteger(max) || max < 1 || max > 1000) return fail('Uses must be a whole number from 1 to 1000, or unlimited');
        d.promoCode.maxUses = max;
      }
    }
    if (i.pay != null) {
      const r = validatePaymentMethods(i.pay);
      if ('error' in r) fail(r.error);
      else if (r.v.length) d.pay = r.v;
    }
    return { ok: true, details: d };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message };
    throw e;
  }
}

export const promo: Occasion<PromoDetails> = {
  productType: 'promo_page', label: 'Promo Page', noun: 'promo page', dateNoun: 'promo end',
  layouts: ['noel', 'newyear', 'launch', 'spotlight', 'flashsale', 'menudrop', 'bookslot', 'reveal'], askKids: false,
  validateDetails,
  lockedFieldsChanged: (a, b) => a.businessName !== b.businessName,
  lockedMessage: 'The business name cannot be changed after payment.',
  title: (d) => `${d.businessName} – ${d.headline}`,
  slugBase: (d) => `${d.businessName} promo`,
  expiredSummary: (d) => ({ businessName: d.businessName, headline: d.headline, _purged: true }),
  card: (d) => ({
    kicker: d.businessName ?? '', headline: d.headline ?? '', subline: (d.message ?? '').split('\n')[0],
    dateLine: d.eventDate ? `Until ${longDate(d.eventDate)}` : '', venueLine: d.address ?? '',
  }),
};

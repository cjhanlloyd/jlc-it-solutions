// Promo Page rules shared by the Cloudflare server and the React client. Dependency-free apart from tier types.
import type { Tier } from './tiers.ts';

export const PROMO_LIMITS = {
  items: { standard: 12, premium: 40 }, endDays: { standard: 45, premium: 75 }, purgeDays: 30,
  lines: 20, qty: 99, partyMax: 50, ordersPerPage: 2000, ordersPerPhoneHour: 5,
  name: 60, description: 300, priceMax: 10_000_000, notes: 300,
} as const;

export const ITEM_TAGS = ['new', 'bestseller', 'limited'] as const;
export const ITEM_AVAILABILITY = ['available', 'soldout', 'hidden'] as const;
export const ITEM_MODES = ['order', 'reserve'] as const;

export type PromoItem = {
  name: string; description: string; priceCentavos: number; salePriceCentavos: number | null;
  tag: typeof ITEM_TAGS[number] | null; availability: typeof ITEM_AVAILABILITY[number]; mode: typeof ITEM_MODES[number];
};
export type ItemResult = { ok: true; item: Partial<PromoItem> } | { ok: false; error: string };

const money = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= PROMO_LIMITS.priceMax ? v : null);

// Without `partial`, name and price are required and the rest default. With it, only the fields present are checked
// (a sale price alone cannot be compared with the stored price here: the caller does that).
export function validateItem(input: unknown, partial = false): ItemResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'Product details are missing.' };
  const i = input as Record<string, unknown>;
  const item: Partial<PromoItem> = {};
  const has = (k: string) => i[k] !== undefined;
  if (has('name') || !partial) {
    const n = typeof i.name === 'string' ? i.name.trim() : '';
    if (!n || n.length > PROMO_LIMITS.name) return { ok: false, error: `Product name is required (up to ${PROMO_LIMITS.name} characters).` };
    item.name = n;
  }
  if (has('description') || !partial) {
    const d = i.description ?? '';
    if (typeof d !== 'string' || d.trim().length > PROMO_LIMITS.description) return { ok: false, error: `Description must be ${PROMO_LIMITS.description} characters or fewer.` };
    item.description = d.trim();
  }
  if (has('priceCentavos') || !partial) {
    const p = money(i.priceCentavos);
    if (p === null) return { ok: false, error: 'Price must be from 0 to 100,000 pesos.' };
    item.priceCentavos = p;
  }
  if (has('salePriceCentavos') || !partial) {
    const raw = i.salePriceCentavos ?? null;
    const s = raw === null ? null : money(raw);
    if (raw !== null && s === null) return { ok: false, error: 'Sale price must be from 0 to 100,000 pesos.' };
    const price = item.priceCentavos ?? (typeof i.priceCentavos === 'number' ? i.priceCentavos : null);
    if (s !== null && price !== null && s >= price) return { ok: false, error: 'The sale price must be lower than the price.' };
    item.salePriceCentavos = s;
  }
  if (has('tag') || !partial) {
    const t = i.tag ?? null;
    if (t !== null && !(ITEM_TAGS as readonly unknown[]).includes(t)) return { ok: false, error: `Tag must be one of: ${ITEM_TAGS.join(', ')}.` };
    item.tag = t as PromoItem['tag'];
  }
  if (has('availability') || !partial) {
    const a = i.availability ?? 'available';
    if (!(ITEM_AVAILABILITY as readonly unknown[]).includes(a)) return { ok: false, error: `Availability must be one of: ${ITEM_AVAILABILITY.join(', ')}.` };
    item.availability = a as PromoItem['availability'];
  }
  if (has('mode') || !partial) {
    const m = i.mode ?? 'order';
    if (!(ITEM_MODES as readonly unknown[]).includes(m)) return { ok: false, error: `Mode must be one of: ${ITEM_MODES.join(', ')}.` };
    item.mode = m as PromoItem['mode'];
  }
  return { ok: true, item };
}

const dayNumber = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;

// The promo end date runs from the purchase day (UTC) to the tier's limit. null when fine.
export function endDateError(eventDate: string, purchaseDay: string, tier: Tier): string | null {
  const days = dayNumber(eventDate) - dayNumber(purchaseDay);
  if (!(days >= 0)) return 'The promo end date cannot be before the day of purchase.';
  const max = PROMO_LIMITS.endDays[tier];
  return days > max ? `The promo end date can be at most ${max} days after purchase.` : null;
}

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

export type StoredItem = PromoItem & { id: number };
export type OrderLine = { itemId: number; name: string; qty: number; unitCentavos: number; mode: PromoItem['mode'] };
export const CODE_ERROR = "That promo code isn't valid.";

export const USED_UP_ERROR = 'Sorry, this promo code has been fully redeemed and is no longer available.';

// The owner's line about their code. A use is an order that carried it and was not cancelled.
export function usesSummary(promo: { code: string; maxUses?: number }, orders: { promoCode?: string | null; status: string }[]): string {
  const used = orders.filter((o) => o.promoCode === promo.code && o.status !== 'cancelled').length;
  return `Promo code ${promo.code}: ` + (promo.maxUses ? `${used} of ${promo.maxUses} used · ${Math.max(0, promo.maxUses - used)} left` : `${used} used (unlimited)`);
}

export const codeMatches = (promo: { code: string } | undefined, code: unknown): boolean =>
  !!promo && typeof code === 'string' && code.trim().toUpperCase() === promo.code;

// The server's own price for an order: only item ids and quantities come from the client.
export function priceOrder(
  items: StoredItem[], lines: unknown, promo?: { code: string; percentOff: number }, code?: unknown,
): { ok: true; lines: OrderLine[]; subtotal: number; discount: number; total: number } | { ok: false; error: string } {
  if (!Array.isArray(lines) || !lines.length || lines.length > PROMO_LIMITS.lines) return { ok: false, error: `Choose 1 to ${PROMO_LIMITS.lines} products.` };
  const out: OrderLine[] = [];
  for (const l of lines) {
    const { itemId, qty } = (l ?? {}) as { itemId?: unknown; qty?: unknown };
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > PROMO_LIMITS.qty) return { ok: false, error: `Quantity must be from 1 to ${PROMO_LIMITS.qty}.` };
    const it = items.find((x) => x.id === itemId);
    if (!it || it.availability !== 'available') return { ok: false, error: 'A product in your order is not available.' };
    if (out.some((o) => o.itemId === it.id)) return { ok: false, error: 'Each product can appear only once.' };
    out.push({ itemId: it.id, name: it.name, qty, unitCentavos: it.salePriceCentavos ?? it.priceCentavos, mode: it.mode });
  }
  const subtotal = out.reduce((s, l) => s + l.unitCentavos * l.qty, 0);
  const wanted = typeof code === 'string' && code.trim() !== '';
  if (wanted && !codeMatches(promo, code)) return { ok: false, error: CODE_ERROR };
  const discount = wanted && promo ? Math.floor(subtotal * promo.percentOff / 100) : 0;
  return { ok: true, lines: out, subtotal, discount, total: subtotal - discount };
}

type ItemRow = { id: number; name: string; description: string; price_centavos: number; sale_price_centavos: number | null; tag: PromoItem['tag']; availability: PromoItem['availability']; mode: PromoItem['mode']; photo_key: string | null };
export const itemOf = (r: ItemRow): StoredItem => ({ id: r.id, name: r.name, description: r.description, priceCentavos: r.price_centavos, salePriceCentavos: r.sale_price_centavos, tag: r.tag, availability: r.availability, mode: r.mode });
export const itemView = (r: ItemRow) => ({ ...itemOf(r), photo: r.photo_key ? `/photos/${r.photo_key}` : null });

export const ORDER_STATUSES = ['new', 'confirmed', 'paid', 'completed', 'cancelled'] as const;

type StatRow = { day: string; itemId: number; views: number; taps: number };
type OrderRow = { day: string; status: string; lines: { itemId: number; qty: number }[] };

// Insights for the manage page. "requested" is every request received; "orders" leaves out cancelled ones.
// Per-product counts are a Premium inclusion. The last 30 days end today (UTC).
export function insightsOf(stats: StatRow[], orders: OrderRow[], names: Record<number, string>, premium: boolean, today: string) {
  const kept = orders.filter((o) => o.status !== 'cancelled');
  const views = stats.reduce((n, s) => n + (s.itemId === 0 ? s.views : 0), 0);
  const days = Array.from({ length: 30 }, (_, i) => new Date(dayNumber(today) * 86_400_000 - (29 - i) * 86_400_000).toISOString().slice(0, 10)).map((day) => ({
    day, views: stats.reduce((n, s) => n + (s.itemId === 0 && s.day === day ? s.views : 0), 0), orders: kept.filter((o) => o.day === day).length,
  }));
  const items = premium ? Object.keys(names).map(Number).map((itemId) => ({
    itemId, name: names[itemId],
    taps: stats.reduce((n, s) => n + (s.itemId === itemId ? s.taps : 0), 0),
    qty: kept.reduce((n, o) => n + o.lines.reduce((m, l) => m + (l.itemId === itemId ? l.qty : 0), 0), 0),
  })).sort((a, b) => b.taps - a.taps || b.qty - a.qty) : [];
  return {
    totals: { views, taps: stats.reduce((n, s) => n + (s.itemId === 0 ? 0 : s.taps), 0), orders: kept.length, requested: orders.length, conversion: views ? kept.length / views : 0 },
    days, items,
  };
}

// A stored phone as a tel:/sms: number: 639… and other country codes need a plus; a local number starting with 0 is dialled as stored.
export const dialOf = (phone: string): string => (phone.startsWith('0') ? phone : `+${phone}`);

// Philippine time is UTC+8 with no DST. A promo runs until its end date and time there (the whole date when no time is set).
const PH_MS = 8 * 3600_000;
export const phToday = (now: Date): string => new Date(now.getTime() + PH_MS).toISOString().slice(0, 10);
export function promoOpen(details: { eventDate: string; eventTime?: string }, now: Date): boolean {
  const end = details.eventTime
    ? Date.parse(`${details.eventDate}T${details.eventTime}:00Z`)
    : Date.parse(`${details.eventDate}T00:00:00Z`) + 86_400_000;
  return now.getTime() < end - PH_MS;
}

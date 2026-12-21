// The shopper's cart: pure helpers. Totals here are for display only; the server prices every order itself.
import { PROMO_LIMITS } from '../../shared/promo-pages.ts';

export type Line = { itemId: number; qty: number };
type Priced = { id: number; priceCentavos: number; salePriceCentavos: number | null; availability?: string };

export const qtyOf = (lines: Line[], itemId: number) => lines.find((l) => l.itemId === itemId)?.qty ?? 0;

// One line per product (the server refuses duplicates); 0 removes it, quantity is capped, and a new product past the line limit is ignored.
export function setQty(lines: Line[], itemId: number, qty: number): Line[] {
  const q = Math.max(0, Math.min(PROMO_LIMITS.qty, Math.floor(qty) || 0));
  const has = lines.some((l) => l.itemId === itemId);
  if (!has) return q && lines.length < PROMO_LIMITS.lines ? [...lines, { itemId, qty: q }] : lines;
  return q ? lines.map((l) => (l.itemId === itemId ? { itemId, qty: q } : l)) : lines.filter((l) => l.itemId !== itemId);
}

export const addLine = (lines: Line[], itemId: number, by = 1) => setQty(lines, itemId, qtyOf(lines, itemId) + by);

export function cartTotals(items: Priced[], lines: Line[]): { count: number; subtotal: number } {
  let count = 0, subtotal = 0;
  for (const l of lines) {
    const it = items.find((x) => x.id === l.itemId);
    if (!it || (it.availability && it.availability !== 'available')) continue;
    count += l.qty;
    subtotal += (it.salePriceCentavos ?? it.priceCentavos) * l.qty;
  }
  return { count, subtotal };
}

// The available item with the biggest percentage off; the first wins a tie.
export function bestDeal(items: (Priced & { name: string })[]): { name: string; percentOff: number } | null {
  let best: { name: string; percentOff: number } | null = null;
  for (const it of items) {
    if (it.salePriceCentavos === null || (it.availability && it.availability !== 'available')) continue;
    const percentOff = Math.round((it.priceCentavos - it.salePriceCentavos) / it.priceCentavos * 100);
    if (percentOff > (best?.percentOff ?? 0)) best = { name: it.name, percentOff };
  }
  return best;
}

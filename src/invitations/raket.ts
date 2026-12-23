// Buyers who arrive from a Raket.ph purchase pay by giving their Raket order number instead of scanning the QR.
const KEY = 'jlc_raket';
export const markRaket = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: they can still pay by QR */ } };
export const fromRaket = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

const OCCASION_TYPES: Record<string, string> = { wedding: 'wedding_invitation', debut: 'debut_invitation', birthday: 'birthday_invitation', promo: 'promo_page' };
const INVITATION_TYPES = ['wedding_invitation', 'debut_invitation', 'birthday_invitation'];

// /raket?for=wedding|debut|birthday|promo&tier=standard|premium: the designs that listing covers. A Raket listing sells one
// tier, so only designs with a package of that tier are offered; the Premium listing covers every invitation occasion.
export function raketDesigns<D extends { productType: string; packages: { tier?: string }[] }>(all: D[], q: URLSearchParams) {
  const tier: 'standard' | 'premium' = q.get('tier') === 'premium' ? 'premium' : 'standard';
  const type = OCCASION_TYPES[q.get('for') ?? ''];
  const types = type && !(tier === 'premium' && type === 'promo_page') ? [type] : INVITATION_TYPES;
  const designs = all.filter((d) => types.includes(d.productType) && d.packages.some((p) => (p.tier ?? 'standard') === tier));
  return { designs, tier, promo: types[0] === 'promo_page' };
}

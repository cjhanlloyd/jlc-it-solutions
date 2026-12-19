import type { InvitationStyle } from './invitation-style';
// Standard / Premium tier rules. Dependency-free: used by the Cloudflare server and the React client.
export type Tier = 'standard' | 'premium';

export const tierOf = (p?: { tier?: unknown } | null): Tier => (p?.tier === 'premium' ? 'premium' : 'standard');
export const photoLimit = (t: Tier): number => (t === 'premium' ? 12 : 6);
export const retentionDays = (t: Tier): number => (t === 'premium' ? 365 : 183);
// Promo pages are purged 30 days after their end date, whatever the tier.
export const expiryDays = (t: Tier, productType?: string | null): number => (productType === 'promo_page' ? 30 : retentionDays(t));
// Standard designs take neither extra (the server rejects them), so drop them, e.g. after switching from a Premium design.
export const forTier = (s: InvitationStyle, t: Tier): InvitationStyle => {
  if (t === 'premium') return s;
  const { intro: _i, music: _m, ...rest } = s;
  return rest;
};

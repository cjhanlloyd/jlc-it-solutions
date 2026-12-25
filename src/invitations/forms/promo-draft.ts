// Pure Promo Page draft helpers; no React so the node tests can load them.
import { PROMO_FULFILMENT, promo, type PromoDetails } from '../../../shared/occasions/promo.ts';

type Pay = { label: string; accountName: string; accountNumber: string };
// Every field is a string (or a checkbox boolean) so inputs stay controlled; check() turns it into server-shape details.
export type PromoDraft = {
  businessName: string; headline: string; message: string; eventDate: string; eventTime: string; cta: PromoDetails['cta'];
  delivery: boolean; pickup: boolean; askDate: boolean;
  phone: string; messengerUrl: string; address: string; mapUrl: string;
  facebook: string; instagram: string; tiktok: string; website: string;
  code: string; percentOff: string; limited: boolean; maxUses: string; pay: Pay[];
};

export const toPromoDraft = (d?: Partial<PromoDetails>): PromoDraft => ({
  businessName: d?.businessName ?? '', headline: d?.headline ?? '', message: d?.message ?? '', eventDate: d?.eventDate ?? '', eventTime: d?.eventTime ?? '',
  cta: d?.cta ?? 'order', delivery: d?.fulfilment?.includes('delivery') ?? true, pickup: d?.fulfilment?.includes('pickup') ?? true, askDate: d?.askDate ?? false,
  phone: d?.phone ?? '', messengerUrl: d?.messengerUrl ?? '', address: d?.address ?? '', mapUrl: d?.mapUrl ?? '',
  facebook: d?.socials?.facebook ?? '', instagram: d?.socials?.instagram ?? '', tiktok: d?.socials?.tiktok ?? '', website: d?.socials?.website ?? '',
  code: d?.promoCode?.code ?? '', percentOff: d?.promoCode ? String(d.promoCode.percentOff) : '',
  limited: !!d?.promoCode?.maxUses, maxUses: d?.promoCode?.maxUses ? String(d.promoCode.maxUses) : '',
  pay: (d?.pay ?? []).map((p) => ({ label: p.label, accountName: p.accountName ?? '', accountNumber: p.accountNumber })),
});

const toDetails = (d: PromoDraft) => ({
  businessName: d.businessName, headline: d.headline, message: d.message, eventDate: d.eventDate, eventTime: d.eventTime, cta: d.cta,
  fulfilment: PROMO_FULFILMENT.filter((f) => d[f]), askDate: d.askDate,
  phone: d.phone, messengerUrl: d.messengerUrl, address: d.address, mapUrl: d.mapUrl,
  socials: { facebook: d.facebook, instagram: d.instagram, tiktok: d.tiktok, website: d.website },
  ...(d.code.trim() || d.percentOff.trim() ? { promoCode: { code: d.code, percentOff: d.percentOff.trim() ? Number(d.percentOff) : 0, ...(d.limited ? { maxUses: Number(d.maxUses) } : {}) } } : {}),
  pay: d.pay.filter((p) => p.label.trim() || p.accountNumber.trim()).map((p) => ({ label: p.label, accountNumber: p.accountNumber, ...(p.accountName.trim() ? { accountName: p.accountName } : {}) })),
});

export const checkPromoDraft = (d: PromoDraft) => promo.validateDetails(toDetails(d));

// While required fields are blank or half-typed, the preview borrows them from `fallback` (the design sample or saved details).
export function previewPromo(d: PromoDraft, fallback: PromoDraft) {
  const r = checkPromoDraft(d);
  if (r.ok) return r.details;
  const t = toDetails(d);
  return {
    ...t, businessName: d.businessName.trim() || fallback.businessName || 'Your Business', headline: d.headline.trim() || fallback.headline || 'Merry Christmas',
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(d.eventDate) ? d.eventDate : fallback.eventDate,
    socials: Object.fromEntries(Object.entries(t.socials).filter(([, v]) => v.startsWith('https://'))), // a half-typed link would not be a safe link
    promoCode: undefined, pay: undefined, messengerUrl: undefined, mapUrl: d.mapUrl.startsWith('https://') ? d.mapUrl : undefined,
  };
}

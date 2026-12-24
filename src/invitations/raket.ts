// Buyers of a JLC Canva template on Raket.ph land on /raket?t=<template> from the last page of their PDF.
export const RAKET_CODE = 'RAKET10';

// Canva template (its PDF file name) → the website design it was drawn from.
const TEMPLATES: Record<string, string> = {
  'wedding-classic': 'wedding', 'wedding-filipiniana': 'filipiniana-wedding', debut: 'debut', 'kids-birthday': 'birthday',
};
const INVITATION_TYPES = ['wedding_invitation', 'debut_invitation', 'birthday_invitation'];

// The matching design first, then the rest of that occasion; the business pack gets promo pages; anything else every invitation.
export function raketPick<D extends { slug: string; productType: string }>(all: D[], t: string | null) {
  const promo = t === 'business-pack';
  const match = all.find((d) => d.slug === TEMPLATES[t ?? '']);
  const types = promo ? ['promo_page'] : match ? [match.productType] : INVITATION_TYPES;
  return { match, more: all.filter((d) => d !== match && types.includes(d.productType)), promo };
}

// What the attire and gifts sections show. Pure, so node tests can check it without rendering.
import type { ReactNode } from 'react';
import type { ExtraEvent, Extras, GalleryLayout, GiftMethod } from '../../shared/extras.ts';

export type Attire = NonNullable<Extras['attire']>;
export type AttirePhoto = { url: string; caption?: string | null };
export type WishItem = { id: number; name: string; note?: string | null; link?: string | null; priceCentavos?: number | null; reserved: boolean; reservedByYou?: boolean };
// Everything the layouts need for the event sections. Previews pass no handlers, so they show no reserve buttons.
export type EventData = {
  attire?: Attire; attirePhotos?: AttirePhoto[]; giftItems?: WishItem[]; giftMethods?: GiftMethod[];
  onReserve?: (item: WishItem) => void; onRelease?: (item: WishItem) => void;
  busyId?: number | null; wishMessage?: { id: number; text: string; error?: boolean } | null;
  // Gallery: the layout of every photo block, approved guest photos, and the guest page's "Share your photos" form
  galleryLayout?: GalleryLayout; guestPhotos?: string[]; guestShare?: ReactNode;
  extraEvents?: ExtraEvent[]; livestream?: Extras['livestream'];
};

// Whether a layout shows its Attire & motif and Gifts sections. The dress code, gift note and QR live in details and the invitation.
export const hasAttire = (e?: EventData, dressCode?: string) => !!(dressCode || e?.attire?.motif || e?.attire?.palette?.length || e?.attire?.notes || e?.attirePhotos?.length);
export const hasGiftExtras = (e?: EventData, note?: string, qr?: string) => !!(note || qr || e?.giftItems?.length || e?.giftMethods?.length);

// The event data from a guest-shaped payload (the guest API, or the admin and manage previews), without the guest page's handlers.
export const viewEvents = (d: { extras?: Extras; attirePhotos?: AttirePhoto[]; giftItems?: WishItem[]; guestPhotos?: string[] }): EventData => ({
  attire: d.extras?.attire, attirePhotos: d.attirePhotos, giftItems: d.giftItems, giftMethods: d.extras?.gifts?.methods,
  galleryLayout: d.extras?.gallery?.layout, guestPhotos: d.guestPhotos, extraEvents: d.extras?.events, livestream: d.extras?.livestream,
});

export const peso = (centavos: number) =>
  `₱${(centavos / 100).toLocaleString('en-PH', { minimumFractionDigits: centavos % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export type WishState = 'none' | 'open' | 'reserved' | 'yours';
export const wishState = (item: WishItem, interactive: boolean): WishState =>
  !interactive ? 'none' : item.reservedByYou ? 'yours' : item.reserved ? 'reserved' : 'open';

// What the loading screen waits for, so the first page shown is the finished one: the banner, the
// homepage's designs and reviews, and the brand fonts. Capped, so a slow request never holds the page back.
import { fetchSite } from './site-api.ts';
import { fetchDesigns } from './designs-api.ts';
import { fetchReviews } from './reviews-api.ts';

export const FIRST_PAINT_CAP_MS = 3000;

export function firstPaintReady(home: boolean, cap = FIRST_PAINT_CAP_MS): Promise<void> {
  const fonts = typeof document !== 'undefined' && document.fonts
    ? [document.fonts.load('600 1em "Cormorant Garamond"'), document.fonts.load('400 1em Inter'), document.fonts.load('600 1em Inter')]
    : [];
  const wanted: Promise<unknown>[] = [fetchSite(), ...fonts, ...(home ? [fetchDesigns(), fetchReviews(6)] : [])];
  // Failures count as done: each page already has its own fallback for a missing piece.
  return Promise.race([Promise.allSettled(wanted).then(() => {}), new Promise<void>((r) => setTimeout(r, cap))]);
}

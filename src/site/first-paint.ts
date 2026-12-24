// What the loading screen waits for, so the first page shown is the finished one: the banner, the brand fonts,
// the designs on pages that list them and the homepage's reviews. Capped, so a slow request never holds the page back.
import { fetchSite } from './site-api.ts';
import { fetchDesigns } from './designs-api.ts';
import { fetchReviews } from './reviews-api.ts';

export const FIRST_PAINT_CAP_MS = 3000;

/** Pages that list designs and would otherwise open on a placeholder. */
export const DESIGN_PAGES = ['home', 'designs', 'promoPages', 'design', 'occasion', 'raket'];

/** also: more to wait for under the same cap (the page's own code). */
export function firstPaintReady(page: string, cap = FIRST_PAINT_CAP_MS, also: Promise<unknown>[] = []): Promise<void> {
  const fonts = typeof document !== 'undefined' && document.fonts
    ? [document.fonts.load('600 1em "Cormorant Garamond"'), document.fonts.load('400 1em Inter'), document.fonts.load('600 1em Inter')]
    : [];
  const wanted: Promise<unknown>[] = [fetchSite(), ...fonts, ...also, ...(DESIGN_PAGES.includes(page) ? [fetchDesigns()] : []), ...(page === 'home' ? [fetchReviews(6)] : [])];
  // Failures count as done: each page already has its own fallback for a missing piece.
  return Promise.race([Promise.allSettled(wanted).then(() => {}), new Promise<void>((r) => setTimeout(r, cap))]);
}

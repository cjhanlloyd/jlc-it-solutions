// The one editor's tabs, the same in every stage. Pure: node tests load this file.
import type { Tier } from '../../../shared/tiers.ts';

export type Stage = 'draft' | 'pending' | 'live';
export type Lock = 'none' | 'names' | 'all';
export type TabId = 'details' | 'design' | 'photos' | 'attire' | 'gifts' | 'events' | 'gallery' | 'music' | 'guest-photos' | 'booth' | 'checkin' | 'products';
export type EditorTab = { id: TabId; label: string; premium: boolean; locked: boolean };

const INVITATION: [TabId, string, boolean][] = [
  ['details', 'Details', false], ['design', 'Design', false], ['photos', 'Photos & cover', false], ['attire', 'Attire', false], ['gifts', 'Gifts', false],
  ['events', 'Events & livestream', false], ['gallery', 'Gallery', false],
  ['music', 'Own music', true], ['guest-photos', 'Guest photos', true], ['booth', 'Photo booth', true], ['checkin', 'Check-in', true],
];
const PROMO: [TabId, string, boolean][] = [['details', 'Details', false], ['design', 'Design', false], ['photos', 'Photos & logo', false], ['products', 'Products', false]];

// premium: the feature needs Premium (shown on Standard with a badge). locked: the designer has the content (custom orders).
// tier and stage are not needed yet: every stage shows the same tabs.
export function editorTabs({ productType, lock }: { productType: string; tier: Tier; stage: Stage; lock: Lock }): EditorTab[] {
  return (productType === 'promo_page' ? PROMO : INVITATION).map(([id, label, premium]) => ({ id, label, premium, locked: lock === 'all' }));
}

const REFUSAL_TABS: string[] = ['details', 'design', 'photos', 'attire', 'gifts', 'events', 'music', 'booth', 'checkin', 'products'];
// The tab a checkout refusal names; guest photo problems come back as 'photos' but belong on the Guest photos tab.
export function refusalTab(tab: unknown, error: string): TabId | null {
  if (typeof tab !== 'string') return null;
  if (tab === 'photos' && /guest photo/i.test(error)) return 'guest-photos';
  return REFUSAL_TABS.includes(tab) ? (tab as TabId) : 'details';
}

// Feature tabs keep their own Save buttons: the first one (in tab order) holding edits it has not saved.
export const firstUnsaved = (tabs: EditorTab[], dirty: Partial<Record<TabId, boolean>>): EditorTab | null => tabs.find((t) => dirty[t.id]) ?? null;

export const LIVE_MSG = 'Your invitation is live — open it from the link in your email.';
// A save or reload answered 404. Going live replaces the order's token, so while pending that is the likely cause.
export const goneError = (stage: Stage | undefined): string => (stage === 'pending' ? LIVE_MSG : 'This link no longer works. Reload the page to see why.');

// The extras behind the Premium tabs. A Standard draft keeps none (checkout refuses them, and those tabs are closed on Standard).
const PREMIUM_EXTRAS = ['guestPhotos', 'booth', 'checkin'];
export const standardExtras = <T extends Record<string, unknown>>(extras: T): Partial<T> | null =>
  PREMIUM_EXTRAS.some((k) => k in extras) ? Object.fromEntries(Object.entries(extras).filter(([k]) => !PREMIUM_EXTRAS.includes(k))) as Partial<T> : null;

// The guided flow's steps and required fields. Pure: node tests load this file.
import type { Tier } from '../../../shared/tiers.ts';
import { editorTabs, type Stage, type TabId } from './tabs.ts';

export type StepId = 'details' | 'look' | 'extras' | 'review' | 'checkout';
export type EditorStep = { id: StepId; title: string; tabs: TabId[] };

const FIRST_TABS: TabId[] = ['details', 'design', 'photos'];

// sellsPremium: the design offers Premium, so a Standard customer sees the Premium extras too.
export function editorSteps({ productType, tier, stage, sellsPremium }: { productType: string; tier: Tier; stage: Stage; sellsPremium: boolean }): EditorStep[] {
  const extras = editorTabs({ productType, tier, stage, lock: 'none' })
    .filter((t) => !FIRST_TABS.includes(t.id) && (!t.premium || tier === 'premium' || sellsPremium));
  const steps: EditorStep[] = [
    { id: 'details', title: 'Your details', tabs: ['details'] },
    { id: 'look', title: 'Look & photos', tabs: ['design', 'photos'] },
    { id: 'extras', title: productType === 'promo_page' ? 'Products' : 'Extras (optional)', tabs: extras.map((t) => t.id) },
  ];
  return stage === 'draft' ? [...steps, { id: 'review', title: 'Review', tabs: [] }, { id: 'checkout', title: 'Checkout', tabs: [] }] : steps;
}

export type Missing = { label: string; fieldId: string };

// [label as the form shows it, input id, path in the draft]
type Required = [string, string, string];
const REQUIRED: Record<string, Required[]> = {
  wedding_invitation: [['Partner 1 name', 'f-partner1', 'partner1'], ['Partner 2 name', 'f-partner2', 'partner2'], ['Wedding date', 'f-eventDate', 'eventDate'], ['Ceremony venue name', 'f-ceremony-name', 'ceremony.name']],
  debut_invitation: [['Name', 'f-debutante', 'debutante'], ['Debut date', 'f-eventDate', 'eventDate'], ['Venue name', 'f-venue-name', 'venue.name']],
  birthday_invitation: [['Name', 'f-celebrant', 'celebrant'], ['Party date', 'f-eventDate', 'eventDate'], ['Venue name', 'f-venue-name', 'venue.name']],
  promo_page: [['Business name', 'f-businessName', 'businessName'], ['Headline', 'f-headline', 'headline'], ['Promo ends on', 'f-eventDate', 'eventDate']],
};

export const missingRequired = (productType: string, draft: any): Missing[] =>
  (REQUIRED[productType] ?? [])
    .filter(([, , path]) => !String(path.split('.').reduce((v, k) => v?.[k], draft) ?? '').trim())
    .map(([label, fieldId]) => ({ label, fieldId }));

// Step 1's Next: the required fields, then a custom package's designer notes, in one list.
export const stepOneMissing = (productType: string, draft: any, needsNotes: boolean, notes: string): Missing[] => [
  ...missingRequired(productType, draft),
  ...(needsNotes && !notes.trim() ? [{ label: 'Notes for the designer', fieldId: 'designer-notes' }] : []),
];

export const EXTRA_INFO: Record<TabId, string> = {
  details: 'Names, date, venue and your message.',
  design: 'The design, colours and style of your page.',
  photos: 'Your photos and cover picture.',
  attire: 'Show guests the dress code, motif colours and sample outfits.',
  gifts: 'Add a gift note, a payment QR code or a wish list.',
  events: 'List other events and add a livestream link.',
  gallery: 'Share a photo gallery on your invitation.',
  music: 'Play your own song on your invitation.',
  'guest-photos': 'Let guests send photos for you to approve.',
  booth: 'Let guests take framed selfies on their phones.',
  checkin: 'Scan guests’ entry passes at the door.',
  products: 'List what you sell so customers can order.',
};

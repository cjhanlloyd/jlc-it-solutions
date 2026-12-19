import type React from 'react';
import { DetailsForm, checkDraft, previewDetails, toDraft } from './WeddingForm';
import { BirthdayForm } from './BirthdayForm';
import { checkBirthdayDraft, previewBirthday, toBirthdayDraft } from './birthday-draft';
import { DebutForm } from './DebutForm';
import { PromoForm } from './PromoForm';
import { checkPromoDraft, previewPromo, toPromoDraft } from './promo-draft';
import { checkDebutDraft, previewDebut, toDebutDraft } from './debut-draft';

export type OccasionForm<Draft = any> = {
  toDraft(d?: any): Draft; // every field as a string, like the wedding Draft
  check(d: Draft): { ok: true; details: any } | { ok: false; error: string };
  preview(d: Draft, fallback: Draft): any; // fills half-typed required fields from the sample/saved details
  Form: React.ComponentType<{ draft: Draft; onChange: (d: Draft) => void; lockNames?: boolean; logo?: string | null; onLogo?: (v: string | null) => void; qr?: string | null; onQr?: (v: string | null) => void; maxDays?: number }>; // logo, qr and maxDays: promo pages only
};

export const FORMS: Record<string, OccasionForm> = {
  wedding_invitation: { toDraft, check: (d) => checkDraft(d) as any, preview: previewDetails, Form: DetailsForm },
  birthday_invitation: { toDraft: toBirthdayDraft, check: checkBirthdayDraft, preview: previewBirthday, Form: BirthdayForm },
  debut_invitation: { toDraft: toDebutDraft, check: checkDebutDraft, preview: previewDebut, Form: DebutForm },
  promo_page: { toDraft: toPromoDraft, check: checkPromoDraft, preview: previewPromo, Form: PromoForm },
};

export const formOf = (productType: string | null | undefined): OccasionForm | null =>
  (productType && Object.prototype.hasOwnProperty.call(FORMS, productType) ? FORMS[productType] : null);

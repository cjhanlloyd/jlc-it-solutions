// Pure wedding draft helpers; no React so the node tests can load them.
import type { Venue } from '../../../shared/invitation-fields.ts';
import { validateDetails, type EntourageGroup, type InvitationDetails } from '../../../shared/occasions/wedding.ts';

// Entourage names are edited as one name per line.
export type EntourageDraft = { role: string; names: string };
export type Draft = Omit<InvitationDetails, 'entourage'> & { reception: Venue; dressCode: string; message: string; rsvpDeadline: string; giftsNote: string; entourage: EntourageDraft[] };

export const lines = (s: string): string[] => s.split('\n').map((n) => n.trim()).filter(Boolean);
export const toGroups = (e: EntourageDraft[]): EntourageGroup[] => e.map((g) => ({ role: g.role, names: lines(g.names) }));
const emptyVenue = (): Venue => ({ name: '', address: '', mapUrl: '' });
export const toDraft = (d?: Partial<Omit<InvitationDetails, 'entourage'>> & { entourage?: { role: string; names: string[] | string }[] }): Draft => ({
  partner1: '', partner2: '', eventDate: '', eventTime: '', schedule: [],
  dressCode: '', message: '', rsvpDeadline: '', giftsNote: '',
  ...d,
  // Saved details hold name lists; a draft restored from the browser already holds text.
  entourage: (d?.entourage ?? []).map((g) => ({ role: g.role, names: Array.isArray(g.names) ? g.names.join('\n') : g.names })),
  ceremony: { ...emptyVenue(), ...d?.ceremony },
  reception: { ...emptyVenue(), ...d?.reception },
});

// validateDetails silently drops a reception without a name, so the form insists on it instead.
export const receptionNeedsName = (d: Draft) => !d.reception.name.trim() && !!(d.reception.address.trim() || d.reception.mapUrl.trim());
export function checkDraft(d: Draft) {
  if (receptionNeedsName(d)) return { ok: false as const, error: 'Reception name is required (or clear the reception fields)' };
  return validateDetails({ ...d, entourage: toGroups(d.entourage) });
}

// While required fields are empty or half-typed, the preview borrows them from `fallback` (the design sample or the saved details).
export function previewDetails(d: Draft, fallback: Draft): InvitationDetails {
  return {
    ...d,
    entourage: toGroups(d.entourage).filter((g) => g.names.length && g.role.trim()),
    partner1: d.partner1.trim() || fallback.partner1 || 'Partner',
    partner2: d.partner2.trim() || fallback.partner2 || 'Partner',
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(d.eventDate) ? d.eventDate : fallback.eventDate,
    ceremony: d.ceremony.name.trim() ? d.ceremony : fallback.ceremony,
    reception: d.reception.name.trim() ? d.reception : undefined,
    schedule: d.schedule.filter((s) => s.time && s.label.trim()),
  };
}

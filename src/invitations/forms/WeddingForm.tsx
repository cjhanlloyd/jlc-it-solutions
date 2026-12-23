// The wedding form pieces, moved unchanged from kit.tsx.
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import React from 'react';
import { LIMITS, type Venue } from '../../../shared/invitation-fields';
import { receptionNeedsName, lines, type Draft, type EntourageDraft } from './wedding-draft';
import { Field, Section, inputCls } from '../kit';

// The form always holds every field as a string; validateDetails drops the empty optional ones.
export { toDraft, checkDraft, previewDetails, receptionNeedsName, type Draft } from './wedding-draft';
const ROLES = ['Principal sponsors', 'Secondary sponsors – Candle', 'Secondary sponsors – Veil', 'Secondary sponsors – Cord', 'Best man', 'Maid of honor', 'Matron of honor', 'Groomsmen', 'Bridesmaids', 'Ring bearer', 'Coin bearer', 'Bible bearer', 'Flower girls'];

// The details form used by the customiser and the manage page. `lockNames` shows the partner names read-only.
export function DetailsForm({ draft, onChange, lockNames = false }: { draft: Draft; onChange: (d: Draft) => void; lockNames?: boolean }) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const setVenue = (k: 'ceremony' | 'reception', patch: Partial<Venue>) => set({ [k]: { ...draft[k], ...patch } });
  const setItem = (i: number, patch: Partial<Draft['schedule'][number]>) =>
    set({ schedule: draft.schedule.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const setGroup = (i: number, patch: Partial<EntourageDraft>) => set({ entourage: draft.entourage.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const moveGroup = (i: number, by: -1 | 1) => {
    const e = [...draft.entourage];
    [e[i], e[i + by]] = [e[i + by], e[i]];
    set({ entourage: e });
  };
  const iconBtn = 'p-3 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-600';
  // The dress code and gift note are edited in the Attire & motif and Gifts sections.
  const text = (k: 'message') => ({
    value: draft[k], maxLength: LIMITS[k], onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => set({ [k]: e.target.value }),
  });
  const venueFields = (k: 'ceremony' | 'reception', label: string) => (
    <>
      <Field label={`${label} venue name${k === 'ceremony' ? ' *' : ''}`} error={k === 'reception' && receptionNeedsName(draft) ? 'Please add the reception venue name, or clear the reception fields.' : undefined}>
        <input id={`f-${k}-name`} className={inputCls} value={draft[k].name} maxLength={LIMITS.venueName} required={k === 'ceremony'} onChange={(e) => setVenue(k, { name: e.target.value })} placeholder={k === 'ceremony' ? 'e.g. San Agustin Church' : 'e.g. The Manila Hotel'} />
      </Field>
      <Field label="Address">
        <input className={inputCls} value={draft[k].address} maxLength={LIMITS.address} onChange={(e) => setVenue(k, { address: e.target.value })} />
      </Field>
      <Field label="Google Maps link" hint="Optional. Paste the link from Google Maps so guests can tap for directions.">
        <input className={inputCls} type="url" inputMode="url" value={draft[k].mapUrl} maxLength={LIMITS.mapUrl} onChange={(e) => setVenue(k, { mapUrl: e.target.value })} placeholder="https://maps.app.goo.gl/..." />
      </Field>
    </>
  );

  return (
    <div className="space-y-6">
      <Section title="The couple">
        <div className="grid sm:grid-cols-2 gap-4">
          {(['partner1', 'partner2'] as const).map((k, i) => (
            <div key={k}><Field label={`Partner ${i + 1} name *`}>
              <input id={`f-${k}`} className={inputCls} value={draft[k]} maxLength={LIMITS.name} required disabled={lockNames} onChange={(e) => set({ [k]: e.target.value })} placeholder={i ? 'e.g. Juan' : 'e.g. Maria'} />
            </Field></div>
          ))}
        </div>
        {lockNames
          ? <p className="text-[13px] text-slate-500">Names can't be changed after payment. Contact us if there's a typo.</p>
          : <p className="text-[13px] text-slate-500">Please double-check the spelling: names can't be changed after payment.</p>}
      </Section>

      <Section title="When">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Wedding date *">
            <input id="f-eventDate" className={inputCls} type="date" value={draft.eventDate} required min={new Date().toISOString().slice(0, 10) /* UTC, like the server check */} onChange={(e) => set({ eventDate: e.target.value })} />
          </Field>
          <Field label="Start time">
            <input className={inputCls} type="time" value={draft.eventTime} onChange={(e) => set({ eventTime: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="Ceremony">{venueFields('ceremony', 'Ceremony')}</Section>
      <Section title="Reception (optional)">{venueFields('reception', 'Reception')}</Section>

      <Section title="Schedule (optional)">
        {draft.schedule.map((s, i) => (
          <div key={i} className="flex gap-2 items-end">
            <Field label="Time">
              <input className={`${inputCls} w-32`} type="time" value={s.time} required onChange={(e) => setItem(i, { time: e.target.value })} />
            </Field>
            <div className="flex-1">
              <Field label="What happens">
                <input className={inputCls} value={s.label} maxLength={LIMITS.scheduleLabel} required onChange={(e) => setItem(i, { label: e.target.value })} placeholder="e.g. Cocktails" />
              </Field>
            </div>
            <button type="button" onClick={() => set({ schedule: draft.schedule.filter((_, j) => j !== i) })} className="p-3 rounded-xl text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-600" aria-label={`Remove schedule item ${i + 1}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {draft.schedule.length < LIMITS.scheduleItems && (
          <button type="button" onClick={() => set({ schedule: [...draft.schedule, { time: '', label: '' }] })} className="inline-flex items-center min-h-11 text-xs font-bold uppercase tracking-wider font-display text-slate-700 hover:text-slate-900 cursor-pointer">
            <Plus className="h-4 w-4 mr-1" /> Add schedule item
          </button>
        )}
      </Section>

      <Section title="Entourage & sponsors (optional)">
        <p className="text-[13px] text-slate-500">Pick a role or type your own, then list the names, one per line.</p>
        <datalist id="entourage-roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
        {draft.entourage.map((g, i) => {
          const n = lines(g.names).length;
          return (
            <div key={i} className="rounded-xl border border-slate-200 p-3 space-y-3">
              <Field label={`Group ${i + 1} role`}>
                <input className={inputCls} list="entourage-roles" value={g.role} maxLength={LIMITS.entourageRole} onChange={(e) => setGroup(i, { role: e.target.value })} placeholder="e.g. Principal sponsors" />
              </Field>
              <Field label={`Group ${i + 1} names`} hint={`${n} of ${LIMITS.entourageNames} names`}>
                <textarea className={inputCls} rows={4} value={g.names} onChange={(e) => setGroup(i, { names: e.target.value })} aria-invalid={n > LIMITS.entourageNames || undefined} />
              </Field>
              <div className="flex gap-1">
                <button type="button" disabled={i === 0} onClick={() => moveGroup(i, -1)} className={iconBtn} aria-label={`Move group ${i + 1} up`}><ArrowUp className="h-4 w-4" /></button>
                <button type="button" disabled={i === draft.entourage.length - 1} onClick={() => moveGroup(i, 1)} className={iconBtn} aria-label={`Move group ${i + 1} down`}><ArrowDown className="h-4 w-4" /></button>
                <button type="button" onClick={() => set({ entourage: draft.entourage.filter((_, j) => j !== i) })} className={`${iconBtn} hover:text-red-700 hover:bg-red-50`} aria-label={`Remove group ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          );
        })}
        {draft.entourage.length < LIMITS.entourageGroups && (
          <button type="button" onClick={() => set({ entourage: [...draft.entourage, { role: '', names: '' }] })} className="inline-flex items-center min-h-11 text-xs font-bold uppercase tracking-wider font-display text-slate-700 hover:text-slate-900 cursor-pointer">
            <Plus className="h-4 w-4 mr-1" /> Add a group
          </button>
        )}
      </Section>

      <Section title="Notes for guests (optional)">
        <Field label="Message to guests"><textarea className={inputCls} rows={4} {...text('message')} /></Field>
        <Field label="Last day for guests to reply" hint="Guests can't reply after this date.">
          <input className={inputCls} type="date" value={draft.rsvpDeadline} onChange={(e) => set({ rsvpDeadline: e.target.value })} />
        </Field>
      </Section>
    </div>
  );
}


// Manage page "Program & livestream": extra events (civil wedding, after-party) and a livestream link, saved as extras.events and extras.livestream (all tiers).
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { EVENTS_MAX, type ExtraEvent, type Extras } from '../../../shared/extras';
import { LIMITS } from '../../../shared/invitation-fields';
import { Alert, inputCls, labelCls } from '../kit';
import { btnCls, ghostBtn, OFFLINE, postJson, useReportDirty, useSaved, useStepSave, type Api, type SaveRegistry } from './shared';

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

export default function ScheduleTab({ api, extras, getExtras, onExtras, onDirty, registry, auto }: { api: Api; extras: Extras; getExtras?: () => Extras; /* current extras, ahead of the next render */ onExtras: (e: Extras) => void; onDirty?: (dirty: boolean) => void; registry?: SaveRegistry; auto?: boolean }) {
  const [events, setEvents] = React.useState<ExtraEvent[]>(extras.events ?? []);
  const [url, setUrl] = React.useState(extras.livestream?.url ?? '');
  const [note, setNote] = React.useState(extras.livestream?.note ?? '');
  const saved = useSaved({ events, url, note });
  useReportDirty(onDirty, saved.dirty);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const set = (i: number, patch: Partial<ExtraEvent>) => setEvents(events.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  async function save(): Promise<string | null> {
    const kept = events.filter((v) => v.label.trim() || v.date || v.venue.trim()); // an untouched new event is ignored
    const half = kept.findIndex((v) => !v.label.trim() || !v.date || !v.venue.trim());
    if (half >= 0) {
      const text = `${kept[half].label.trim() || `Event ${events.indexOf(kept[half]) + 1}`} needs a name, date and venue, or remove it.`;
      setMsg({ kind: 'error', text });
      return text;
    }
    setBusy(true); setMsg(null);
    const { events: _e, livestream: _l, ...rest } = getExtras?.() ?? extras;
    const clean = kept.map((v) => ({ id: v.id, label: v.label, date: v.date, venue: v.venue, ...(v.time ? { time: v.time } : {}), ...(v.address?.trim() ? { address: v.address.trim() } : {}), ...(v.mapUrl?.trim() ? { mapUrl: v.mapUrl.trim() } : {}) }));
    const next = { ...rest, ...(clean.length ? { events: clean } : {}), ...(url.trim() ? { livestream: { url: url.trim(), ...(note.trim() ? { note: note.trim() } : {}) } } : {}) };
    const snap = saved.snapshot;
    let error: string | null = null;
    try {
      const res = await postJson(api, '/extras', { extras: next });
      const b = await res.json().catch(() => ({}));
      if (res.ok) { onExtras(b.extras); saved.mark(snap); setMsg({ kind: 'success', text: 'Saved. Your guests see these right away.' }); }
      else error = b.error || 'Something went wrong. Please try again.';
    } catch { error = OFFLINE; }
    if (error) setMsg({ kind: 'error', text: error });
    setBusy(false);
    return error;
  }
  useStepSave(registry, 'events', { label: 'Program & livestream', dirty: saved.dirty, save });

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-8">
      <section aria-labelledby="sch-events-h" className="space-y-4">
        <h3 id="sch-events-h" className="text-sm font-extrabold text-slate-900 font-display">Other events ({events.length}/{EVENTS_MAX})</h3>
        {events.length === 0 && <p className="text-sm text-slate-600">Add a civil wedding, an after-party or any other event your guests should know about.</p>}
        {events.map((v, i) => (
          <fieldset key={v.id} className="space-y-3 rounded-2xl border border-slate-200 p-3">
            <legend className="px-1 text-sm font-semibold text-slate-900">Event {i + 1}</legend>
            <div><label htmlFor={`sch-label-${v.id}`} className={labelCls}>Event name</label><input id={`sch-label-${v.id}`} required maxLength={40} value={v.label} onChange={(e) => set(i, { label: e.target.value })} className={inputCls} placeholder="Civil wedding" /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor={`sch-date-${v.id}`} className={labelCls}>Date</label><input id={`sch-date-${v.id}`} type="date" required value={v.date} onChange={(e) => set(i, { date: e.target.value })} className={inputCls} /></div>
              <div><label htmlFor={`sch-time-${v.id}`} className={labelCls}>Time (optional)</label><input id={`sch-time-${v.id}`} type="time" value={v.time ?? ''} onChange={(e) => set(i, { time: e.target.value })} className={inputCls} /></div>
            </div>
            <div><label htmlFor={`sch-venue-${v.id}`} className={labelCls}>Venue</label><input id={`sch-venue-${v.id}`} required maxLength={LIMITS.venueName} value={v.venue} onChange={(e) => set(i, { venue: e.target.value })} className={inputCls} /></div>
            <div><label htmlFor={`sch-addr-${v.id}`} className={labelCls}>Address (optional)</label><input id={`sch-addr-${v.id}`} maxLength={200} value={v.address ?? ''} onChange={(e) => set(i, { address: e.target.value })} className={inputCls} /></div>
            <div><label htmlFor={`sch-map-${v.id}`} className={labelCls}>Map link (optional)</label><input id={`sch-map-${v.id}`} type="url" maxLength={LIMITS.mapUrl} value={v.mapUrl ?? ''} onChange={(e) => set(i, { mapUrl: e.target.value })} className={inputCls} placeholder="https://maps.google.com/..." /></div>
            <button type="button" disabled={busy} onClick={() => setEvents(events.filter((_, j) => j !== i))} className={`${ghostBtn} text-red-700`}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove<span className="sr-only"> event {i + 1}</span></button>
          </fieldset>
        ))}
        {events.length < EVENTS_MAX && <button type="button" disabled={busy} onClick={() => setEvents([...events, { id: newId(), label: '', date: '', venue: '' }])} className={ghostBtn}><Plus className="h-4 w-4" aria-hidden="true" /> Add an event</button>}
      </section>

      <section aria-labelledby="sch-live-h" className="space-y-4 border-t border-slate-200 pt-6">
        <h3 id="sch-live-h" className="text-sm font-extrabold text-slate-900 font-display">Livestream</h3>
        <p className="text-sm text-slate-600">For relatives abroad. Paste a YouTube, Facebook or Zoom link. Leave it empty for no livestream.</p>
        <div><label htmlFor="sch-live-url" className={labelCls}>Livestream link</label><input id="sch-live-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} placeholder="https://youtube.com/live/..." /></div>
        <div><label htmlFor="sch-live-note" className={labelCls}>Note (optional)</label><input id="sch-live-note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="Passcode, or when the stream opens" /></div>
      </section>

      {!auto && <button type="submit" disabled={busy} className={btnCls}>Save events and livestream</button>}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </form>
  );
}

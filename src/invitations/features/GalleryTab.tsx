// Manage page "Gallery": the layout every photo block uses (all tiers), saved as extras.gallery.layout.
import React from 'react';
import type { Extras, GalleryLayout } from '../../../shared/extras';
import { Alert } from '../kit';
import GalleryPicker from './GalleryPicker';
import { btnCls, OFFLINE, postJson, useReportDirty, useSaved, useStepSave, type Api, type SaveRegistry } from './shared';

export default function GalleryTab({ api, extras, getExtras, onExtras, onDirty, registry, auto }: { api: Api; extras: Extras; getExtras?: () => Extras; /* current extras, ahead of the next render */ onExtras: (e: Extras) => void; onDirty?: (dirty: boolean) => void; registry?: SaveRegistry; auto?: boolean }) {
  const [layout, setLayout] = React.useState<GalleryLayout>(extras.gallery?.layout ?? 'grid');
  const saved = useSaved(layout);
  useReportDirty(onDirty, saved.dirty);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  async function save(): Promise<string | null> {
    setBusy(true); setMsg(null);
    const snap = saved.snapshot;
    let error: string | null = null;
    try {
      const res = await postJson(api, '/extras', { extras: { ...(getExtras?.() ?? extras), gallery: { layout } } });
      const b = await res.json().catch(() => ({}));
      if (res.ok) { onExtras(b.extras); saved.mark(snap); setMsg({ kind: 'success', text: 'Saved. Your guests see the new gallery right away.' }); }
      else error = b.error || 'Something went wrong. Please try again.';
    } catch { error = OFFLINE; }
    if (error) setMsg({ kind: 'error', text: error });
    setBusy(false);
    return error;
  }
  useStepSave(registry, 'gallery', { label: 'Gallery', dirty: saved.dirty, save });
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
      <GalleryPicker value={layout} onChange={setLayout} name="manage-gallery" />
      {!auto && <button type="submit" disabled={busy} className={btnCls}>Save gallery</button>}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </form>
  );
}

// Manage page, Products: add, edit, delete and reorder the products a promo page sells.
import React from 'react';
import { Alert, Field, inputCls, peso, photoSrc } from '../invitations/kit';
import { OFFLINE, btnCls, ghostBtn, postJson, useReportDirty, useStepSave, type Api, type Msg, type SaveRegistry } from '../invitations/features/shared';
import { resizePhoto } from '../invitations/studio/resize';
import { ITEM_AVAILABILITY, ITEM_MODES, ITEM_TAGS, PROMO_LIMITS } from '../../shared/promo-pages.ts';

type Item = { id: number; name: string; description: string; priceCentavos: number; salePriceCentavos: number | null; tag: string | null; availability: string; mode: string; photo: string | null; extraPhotos?: string[] };
type Draft = { name: string; description: string; price: string; sale: string; tag: string; availability: string; mode: string; photo: string | null | undefined; extras: string[] | undefined };
const EMPTY: Draft = { name: '', description: '', price: '', sale: '', tag: '', availability: 'available', mode: 'order', photo: undefined, extras: undefined };
const draftOf = (i: Item): Draft => ({ name: i.name, description: i.description, price: String(i.priceCentavos / 100), sale: i.salePriceCentavos === null ? '' : String(i.salePriceCentavos / 100), tag: i.tag ?? '', availability: i.availability, mode: i.mode, photo: undefined, extras: undefined });
const centavos = (s: string) => Math.round(Number(s) * 100);
const LABEL: Record<string, string> = { new: 'New', bestseller: 'Bestseller', limited: 'Limited', available: 'Available', soldout: 'Sold out', hidden: 'Hidden', order: 'Order', reserve: 'Reserve' };

// The server gives /photos/ URLs; before the page is live photoSrc swaps them for the editor's private ones (live: unchanged)
const mediaSrc = (u: string) => (u.startsWith('/photos/') ? photoSrc(u.slice('/photos/'.length)) : u);

export default function ProductsTab({ api, tier, onDirty, registry, auto }: { api: Api; tier: 'standard' | 'premium'; onDirty?: (dirty: boolean) => void; registry?: SaveRegistry; auto?: boolean }) {
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [editing, setEditing] = React.useState<number | 'new' | null>(null);
  const [draft, setDraft] = React.useState<Draft>(EMPTY);
  const [msg, setMsg] = React.useState<Msg | null>(null);
  const [busy, setBusy] = React.useState(false);
  const cap = PROMO_LIMITS.items[tier];
  useReportDirty(onDirty, editing !== null); // a product form left open

  React.useEffect(() => {
    api('/items').then(async (r) => r.ok ? setItems((await r.json()).items) : setMsg({ kind: 'error', text: 'Could not load your products.' })).catch(() => setMsg({ kind: 'error', text: OFFLINE }));
  }, [api]);
  // Resolves null when the server accepted the change, or the error it showed
  const run = async (fn: () => Promise<Response>, done: (j: any) => void): Promise<string | null> => {
    setBusy(true); setMsg(null);
    let error: string | null = null;
    try {
      const res = await fn();
      const j = await res.json().catch(() => ({}));
      if (res.ok) done(j); else error = j.error || 'Something went wrong. Please try again.';
    } catch { error = OFFLINE; }
    if (error) setMsg({ kind: 'error', text: error });
    setBusy(false);
    return error;
  };

  async function save(): Promise<string | null> {
    const price = centavos(draft.price);
    if (!draft.name.trim() || draft.price === '' || !(price >= 0)) {
      const text = 'Enter a product name and a price.';
      setMsg({ kind: 'error', text });
      return text;
    }
    const body = { name: draft.name, description: draft.description, priceCentavos: price, salePriceCentavos: draft.sale === '' ? null : centavos(draft.sale), tag: draft.tag || null, availability: draft.availability, mode: draft.mode, ...(draft.photo !== undefined ? { photo: draft.photo } : {}), ...(draft.extras !== undefined ? { photos: draft.extras } : {}) };
    return run(() => postJson(api, editing === 'new' ? '/items' : `/items/${editing}`, body), ({ item }) => {
      setItems((l) => editing === 'new' ? [...l!, item] : l!.map((x) => (x.id === item.id ? item : x)));
      setEditing(null); setMsg({ kind: 'success', text: 'Product saved. Customers see it right away.' });
    });
  }
  // An untouched "Add a product" form has nothing to save
  useStepSave(registry, 'products', { label: 'Products', dirty: editing !== null && draft !== EMPTY, save });
  if (!items) return <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8">{msg ? <Alert>{msg.text}</Alert> : <p className="text-sm text-slate-600">Loading products…</p>}</section>;

  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const open = (id: number | 'new', d: Draft) => { setEditing(id); setDraft(d); setMsg(null); };
  const remove = (i: Item) => window.confirm(`Delete "${i.name}"? This cannot be undone.`) && run(() => postJson(api, `/items/${i.id}/delete`, {}), () => { setItems((l) => l!.filter((x) => x.id !== i.id)); setMsg({ kind: 'success', text: 'Product deleted.' }); });
  const move = (idx: number, d: number) => {
    const next = [...items]; [next[idx], next[idx + d]] = [next[idx + d], next[idx]];
    run(() => postJson(api, '/items/order', { ids: next.map((x) => x.id) }), () => setItems(next));
  };
  const pick = async (f: File | undefined) => { if (f) try { set({ photo: await resizePhoto(f) }); } catch { setMsg({ kind: 'error', text: 'That photo could not be read. Try another one.' }); } };
  const extras = (list: string[]) => set({ extras: list });
  const addExtra = async (f: File | undefined, cur: string[]) => { if (f) try { extras([...cur, await resizePhoto(f)]); } catch { setMsg({ kind: 'error', text: 'That photo could not be read. Try another one.' }); } };
  const editingItem = typeof editing === 'number' ? items.find((x) => x.id === editing) : undefined;
  const extraList = draft.extras ?? editingItem?.extraPhotos ?? [];
  const shown = draft.photo === undefined ? editingItem?.photo ?? null : draft.photo;

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 space-y-5" aria-labelledby="prod-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="prod-h" className="text-lg font-extrabold text-slate-900 font-display">Products <span className="text-sm font-normal text-slate-600">· {items.length} of {cap}</span></h2>
        {editing === null && <button type="button" className={btnCls} disabled={items.length >= cap} onClick={() => open('new', EMPTY)}>Add a product</button>}
      </div>
      {items.length >= cap && editing === null && <p className="text-sm text-slate-700">You have reached the {cap}-product limit of your package.</p>}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      {editing !== null && (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate className="space-y-4 rounded-2xl border border-slate-200 p-4">
          <h3 className="text-base font-bold text-slate-900">{editing === 'new' ? 'New product' : 'Edit product'}</h3>
          <Field label="Name"><input className={inputCls} maxLength={PROMO_LIMITS.name} required value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Description (optional)"><textarea className={inputCls} rows={2} maxLength={PROMO_LIMITS.description} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Price (pesos)"><input className={inputCls} type="number" inputMode="decimal" min="0" step="0.01" required value={draft.price} onChange={(e) => set({ price: e.target.value })} /></Field>
            <Field label="Sale price (pesos, optional)" hint="Must be lower than the price."><input className={inputCls} type="number" inputMode="decimal" min="0" step="0.01" value={draft.sale} onChange={(e) => set({ sale: e.target.value })} /></Field>
            <Field label="Tag"><select className={inputCls} value={draft.tag} onChange={(e) => set({ tag: e.target.value })}><option value="">None</option>{ITEM_TAGS.map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}</select></Field>
            <Field label="Availability"><select className={inputCls} value={draft.availability} onChange={(e) => set({ availability: e.target.value })}>{ITEM_AVAILABILITY.map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}</select></Field>
            <Field label="Customers can"><select className={inputCls} value={draft.mode} onChange={(e) => set({ mode: e.target.value })}>{ITEM_MODES.map((t) => <option key={t} value={t}>{t === 'order' ? 'Order it' : 'Reserve it'}</option>)}</select></Field>
          </div>
          <div className="space-y-2">
            <Field label="Photo (optional)"><input className={inputCls} type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} /></Field>
            {shown && <div className="flex items-center gap-3"><img src={mediaSrc(shown)} alt="Product preview" className="h-16 w-16 rounded-lg object-cover" /><button type="button" className={ghostBtn} onClick={() => set({ photo: null })}>Remove photo</button></div>}
          </div>
          <ExtraPhotos premium={tier === 'premium'} photos={extraList} onAdd={(f) => addExtra(f, extraList)} onChange={extras} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={btnCls} disabled={busy}>{busy ? 'Saving…' : auto && editing === 'new' ? 'Add product' : auto ? 'Save changes' : 'Save product'}</button>
            <button type="button" className={ghostBtn} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      {items.length === 0 && editing === null ? <p className="text-sm text-slate-600">No products yet. Add your first one so customers can order.</p> : (
        <ul className="divide-y divide-slate-100">
          {items.map((i, idx) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
              {i.photo ? <img src={mediaSrc(i.photo)} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <span className="h-12 w-12 rounded-lg bg-slate-100" aria-hidden="true" />}
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold text-slate-900">{i.name}</p>
                <p className="text-sm text-slate-700">{i.salePriceCentavos === null ? peso(i.priceCentavos) : `${peso(i.salePriceCentavos)} (was ${peso(i.priceCentavos)})`} · {LABEL[i.availability]} · {i.mode === 'order' ? 'Order' : 'Reserve'}{i.tag ? ` · ${LABEL[i.tag]}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={ghostBtn} disabled={busy || idx === 0} onClick={() => move(idx, -1)} aria-label={`Move ${i.name} up`}>Up</button>
                <button type="button" className={ghostBtn} disabled={busy || idx === items.length - 1} onClick={() => move(idx, 1)} aria-label={`Move ${i.name} down`}>Down</button>
                <button type="button" className={ghostBtn} onClick={() => open(i.id, draftOf(i))} aria-label={`Edit ${i.name}`}>Edit</button>
                <button type="button" className={ghostBtn} disabled={busy} onClick={() => remove(i)} aria-label={`Delete ${i.name}`}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Photos 2-4 of a product (Premium). `photos` is the full ordered list of extras; sent as-is, so remove = leave out, reorder = new order.
export function ExtraPhotos({ premium, photos, onAdd, onChange }: { premium: boolean; photos: string[]; onAdd: (f: File | undefined) => void; onChange: (list: string[]) => void }) {
  if (!premium) return <p className="text-sm text-slate-700">Extra product photos (up to 3 more) come with the Premium package.</p>;
  const swap = (i: number, d: number) => { const next = [...photos]; [next[i], next[i + d]] = [next[i + d], next[i]]; onChange(next); };
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-slate-900">More photos (optional, up to 3)</legend>
      <ul className="space-y-2">
        {photos.map((src, i) => (
          <li key={src.slice(-40) + i} className="flex flex-wrap items-center gap-2">
            <img src={mediaSrc(src)} alt={`Product photo ${i + 2}`} className="h-16 w-16 rounded-lg object-cover" />
            <button type="button" className={ghostBtn} disabled={i === 0} onClick={() => swap(i, -1)} aria-label={`Move photo ${i + 2} earlier`}>Earlier</button>
            <button type="button" className={ghostBtn} disabled={i === photos.length - 1} onClick={() => swap(i, 1)} aria-label={`Move photo ${i + 2} later`}>Later</button>
            <button type="button" className={ghostBtn} onClick={() => onChange(photos.filter((_, n) => n !== i))} aria-label={`Remove photo ${i + 2}`}>Remove</button>
          </li>
        ))}
      </ul>
      {photos.length < 3 && <Field label={`Photo ${photos.length + 2}`}><input className={inputCls} type="file" accept="image/*" onChange={(e) => { onAdd(e.target.files?.[0]); e.target.value = ''; }} /></Field>}
    </fieldset>
  );
}

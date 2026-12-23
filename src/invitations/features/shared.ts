import React from 'react';
import type { TabId } from '../editor/tabs.ts';
import type { PanelSave, SaveRegistry } from './step-save.ts';

export { OFFLINE, saveDirty, withTimeout, type PanelSave, type SaveRegistry } from './step-save.ts';

export type Api = (path: string, init?: RequestInit) => Promise<Response>;
export const btnCls = 'inline-flex min-h-11 items-center justify-center rounded-full bg-slate-900 px-6 py-2 text-sm font-bold uppercase tracking-wider text-white hover:bg-slate-700 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';
export const ghostBtn = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';
// The details-backed fields the Attire & motif and Gifts tabs edit; save stores only these (not unsaved Edit details changes) and reports back.
export type Msg = { kind: 'error' | 'success'; text: string };
export type DetailsFields = { dressCode: string; giftsNote: string; giftQr: string | null; set: (patch: { dressCode?: string; giftsNote?: string }) => void; setGiftQr: (v: string | null) => void; save: () => Promise<Msg> };
// Edits a tab has not saved yet: its state differs from what it opened with or last saved. mark(snapshot) after a save
// succeeds, with the snapshot taken when the save was sent (later typing stays unsaved).
export function useSaved(state: unknown) {
  const snapshot = JSON.stringify(state);
  const saved = React.useRef(snapshot);
  const [, rerender] = React.useReducer((n: number) => n + 1, 0);
  return { dirty: snapshot !== saved.current, snapshot, mark: (s: string) => { saved.current = s; rerender(); } };
}
// Tells the editor whether this tab holds unsaved edits (it refuses the preview and warns before leaving).
export function useReportDirty(onDirty: ((dirty: boolean) => void) | undefined, dirty: boolean) {
  React.useEffect(() => { onDirty?.(dirty); }, [dirty]);
  React.useEffect(() => () => onDirty?.(false), []);
}
// Offers this panel's save to the editor. A layout effect, so it is current as soon as the panel re-renders.
export function useStepSave(registry: SaveRegistry | undefined, id: TabId, entry: PanelSave) {
  React.useLayoutEffect(() => { registry?.set(id, entry); return () => { registry?.delete(id); }; });
}
export const postJson = (api: Api, path: string, body: unknown) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

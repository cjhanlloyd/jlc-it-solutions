// Panels save when their step is left. Pure: node tests load this file.
import type { TabId } from '../editor/tabs.ts';

export const OFFLINE = 'We could not reach the server. Please check your connection and try again.';
// save resolves null on success, or the error text
export type PanelSave = { label: string; dirty: boolean; save: () => Promise<string | null> };
export type SaveRegistry = Map<TabId, PanelSave>;

// One at a time, never throws; returns what failed.
export async function saveDirty(registry: SaveRegistry, ids: TabId[]): Promise<{ label: string; error: string }[]> {
  const failed: { label: string; error: string }[] = [];
  for (const id of ids) {
    const panel = registry.get(id);
    if (!panel?.dirty) continue;
    const error = await panel.save().catch(() => OFFLINE);
    if (error) failed.push({ label: panel.label, error });
  }
  return failed;
}

// The value, or fallback if it rejects or takes longer than ms: leaving a step never hangs on a slow save.
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); });
  return Promise.race([promise.catch(() => fallback), late]).finally(() => clearTimeout(timer));
}

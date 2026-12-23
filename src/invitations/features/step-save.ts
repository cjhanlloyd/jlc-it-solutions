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
    // Panels post the whole extras object: let React re-render so the next one does not overwrite this save with old extras
    await new Promise((r) => setTimeout(r));
  }
  return failed;
}

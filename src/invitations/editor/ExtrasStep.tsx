// Step 3: one folded card per extra. On Standard, the Premium extras are one "Upgrade to Premium" card.
// Panels stay mounted while folded, so half-typed entries are kept.
import React from 'react';
import { peso } from '../kit';
import { EXTRA_INFO } from './steps';
import type { EditorTab, TabId } from './tabs';
import type { Tier } from '../../../shared/tiers';

// What to do about an extra that is not saved: an entry only its own button adds, or a save that failed.
const ADD_HINT: Partial<Record<TabId, string>> = {
  gifts: 'Tap “Add gift” to keep it, or clear it.',
  products: 'Fill it in and tap “Add product”, or tap Cancel.',
};
// A failed save points to the error shown inside the card instead of repeating a generic instruction.
export const notSavedHint = (t: TabId, unadded: boolean) => (unadded ? ADD_HINT[t] || 'Finish it or remove it.' : 'It couldn’t be saved: open it to see why.');

type Props = { tabs: EditorTab[]; tier: Tier; panel: (t: TabId) => React.ReactNode; notSaved: Partial<Record<TabId, string>>; upgrade?: { more: number; onUpgrade: () => void } };

export default function ExtrasStep({ tabs, tier, panel, notSaved, upgrade }: Props) {
  const locked = tier !== 'premium' ? tabs.filter((t) => t.premium) : [];
  return (
    <div className="space-y-3">
      {tabs.filter((t) => !locked.includes(t)).map((t) => (
        <details key={t.id} id={`ed-card-${t.id}`} className="group rounded-2xl border border-slate-200 bg-white">
          <summary className="flex min-h-11 cursor-pointer list-none flex-col [&::-webkit-details-marker]:hidden justify-center gap-0.5 px-4 py-3 focus-visible:outline-2 focus-visible:outline-slate-900 rounded-2xl">
            <span className="flex items-center justify-between gap-3 text-base font-extrabold text-slate-900 font-display">
              {t.label}<span aria-hidden="true" className="text-slate-500 transition-transform group-open:rotate-180">▾</span>
            </span>
            <span className="text-[13px] text-slate-600">{EXTRA_INFO[t.id]}</span>
            {notSaved[t.id] && <span className="text-[13px] font-semibold text-amber-800">Not saved yet. {notSaved[t.id]}</span>}
          </summary>
          <div className="space-y-6 border-t border-slate-200 p-4">{panel(t.id)}</div>
        </details>
      ))}
      {locked.length > 0 && upgrade && (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-base font-extrabold text-slate-900 font-display">Upgrade to Premium for {peso(upgrade.more)} more</p>
          <ul className="space-y-2">
            {locked.map((t) => <li key={t.id} className="text-sm text-slate-800"><span className="font-semibold">{t.label}:</span> {EXTRA_INFO[t.id]}</li>)}
          </ul>
          <button type="button" onClick={upgrade.onUpgrade} className="min-h-11 rounded-full border border-slate-900 bg-white px-5 text-sm font-bold text-slate-900 hover:bg-slate-100 cursor-pointer">Switch to Premium</button>
        </div>
      )}
    </div>
  );
}

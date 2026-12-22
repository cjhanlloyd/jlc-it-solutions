// A Premium tab opened on Standard: what the feature does and, while still a draft, a way to switch to Premium.
import type { TabId } from './tabs';

const WHAT: Partial<Record<TabId, string>> = {
  music: 'Upload your own song to play on your invitation.',
  'guest-photos': 'Guests share their photos on your invitation; you approve each one before it shows.',
  booth: 'A photo booth on your invitation: guests take framed photos with their phone and add them to your gallery.',
  checkin: 'QR entry passes for your guests and a door phone that checks them in as they arrive.',
};

// note: shown instead of the button when there is no Premium to switch to (draft only; after ordering upgrades are offline).
export default function PremiumGate({ tab, onUpgrade, note }: { tab: TabId; onUpgrade?: () => void; note?: string }) {
  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <p className="text-xs font-bold uppercase tracking-wider text-amber-900">Premium</p>
      <p className="text-sm text-slate-800">{WHAT[tab]}</p>
      {onUpgrade
        ? <button type="button" onClick={onUpgrade} className="inline-flex min-h-11 items-center rounded-full bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">Switch to Premium</button>
        : <p className="text-sm text-slate-700">{note ?? "Upgrades aren't available online after you order. Contact us if you'd like Premium."}</p>}
    </div>
  );
}

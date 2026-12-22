// The draft's package picker. Moving from Premium to Standard asks first, because Premium choices are removed.
import type { Package } from '../../../shared/packages';
import { tierOf } from '../../../shared/tiers';
import PriceTag from '../../site/PriceTag';
import { PROMO_LIMITS } from '../../../shared/promo-pages';

export const DOWNGRADE_WARNING = 'Switch to Standard? Your Premium choices (opening, music, your own song, guest photos, photo booth and check-in) will be removed, and Standard takes up to 6 photos.';
// A promo page keeps its products: checkout refuses more than Standard allows
export const PROMO_DOWNGRADE_WARNING = `Switch to Standard? Standard takes up to 6 photos and ${PROMO_LIMITS.items.standard} products with one photo each: remove the rest before you order.`;

export default function PackageSwitch({ packages, value, onChange, promo = false }: { packages: Package[]; value: string; onChange: (key: string) => void; promo?: boolean }) {
  const current = packages.find((p) => p.key === value);
  const pick = (p: Package) => {
    if (p.key === value) return;
    if (tierOf(current) === 'premium' && tierOf(p) !== 'premium' && !window.confirm(promo ? PROMO_DOWNGRADE_WARNING : DOWNGRADE_WARNING)) return;
    onChange(p.key);
  };
  if (packages.length < 2) return null;
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-bold uppercase tracking-wider text-slate-700 font-display mb-1.5">Package</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {packages.map((p) => (
          <label key={p.key} className="flex items-start gap-3 rounded-2xl border border-slate-200 p-3 cursor-pointer has-[:checked]:border-slate-900 has-[:checked]:ring-1 has-[:checked]:ring-slate-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-slate-900">
            <input type="radio" name="editor-package" className="mt-1" checked={p.key === value} onChange={() => pick(p)} />
            <span className="min-w-0 text-sm">
              <span className="block font-bold text-slate-900">{p.name}{tierOf(p) === 'premium' && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Premium</span>}</span>
              <PriceTag price={p.priceCentavos} list={p.listPriceCentavos} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

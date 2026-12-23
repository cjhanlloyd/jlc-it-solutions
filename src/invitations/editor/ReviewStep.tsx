// Step 4: the invitation as guests will see it, what the package includes, the package switch and the way back to each step.
import React from 'react';
import { Alert } from '../kit';
import PackageSwitch from './PackageSwitch';
import type { EditorStep } from './steps';
import type { Package } from '../../../shared/packages';

type Props = {
  preview: React.ReactNode; packages: Package[]; pkg: Package; onPackage: (key: string) => void; promo: boolean;
  steps: EditorStep[]; onStep: (i: number) => void; notSaved: [label: string, hint: string][]; onExtras: () => void;
};

export default function ReviewStep({ preview, packages, pkg, onPackage, promo, steps, onStep, notSaved, onExtras }: Props) {
  return (
    <div className="space-y-6">
      {notSaved.length > 0 && (
        <Alert>
          <p className="font-semibold">Not saved yet — finish or remove these:</p>
          <ul className="mt-1 list-disc pl-5">{notSaved.map(([l, hint]) => <li key={l}><span className="font-semibold">{l}:</span> {hint}</li>)}</ul>
          <button type="button" onClick={onExtras} className="mt-2 min-h-11 font-bold underline cursor-pointer">Go back to {promo ? 'Products' : 'Extras'}</button>
        </Alert>
      )}
      <div className="-mx-5 sm:-mx-8 border-y border-slate-200 lg:mx-0 lg:rounded-3xl lg:border">{preview}</div>
      <section aria-labelledby="ed-included" className="space-y-2">
        <h3 id="ed-included" className="text-base font-extrabold text-slate-900 font-display">What's included in {pkg.name}</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{pkg.inclusions.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <PackageSwitch packages={packages} value={pkg.key} onChange={onPackage} promo={promo} />
      <section aria-labelledby="ed-change" className="space-y-2">
        <h3 id="ed-change" className="text-base font-extrabold text-slate-900 font-display">Change something</h3>
        <div className="flex flex-wrap gap-2">
          {steps.map((s, i) => (
            <button key={s.id} type="button" onClick={() => onStep(i)} className="min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100 cursor-pointer">{s.title}</button>
          ))}
        </div>
      </section>
    </div>
  );
}

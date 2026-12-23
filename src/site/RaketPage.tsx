// /raket?for=wedding|debut|birthday|promo&tier=standard|premium: where Raket.ph buyers land from their activation guide.
// Marks this browser so the payment step asks for the Raket order number instead of the QR, then lists the designs
// their listing covers (raketDesigns).
import React from 'react';
import DesignCard from './DesignCard';
import { fetchDesigns, type Design } from './designs-api';
import { markRaket, raketDesigns } from '../invitations/raket';

const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';

export default function RaketPage() {
  const query = React.useMemo(() => new URLSearchParams(window.location.search), []);
  const [all, setAll] = React.useState<Design[] | null | 'offline'>(null);
  React.useEffect(() => { markRaket(); }, []);
  React.useEffect(() => { fetchDesigns().then(setAll, () => setAll('offline')); }, []);
  const { designs, tier, promo } = raketDesigns(Array.isArray(all) ? all : [], query);
  const thing = promo ? 'promo page' : 'invitation';
  const pkg = tier === 'premium' ? 'Premium' : 'Standard';

  return (
    <div className="bg-ivory font-sans text-ink select-text">
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <p className={eyebrow}>Raket.ph purchase</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight sm:text-5xl">Thank you! Let's set up your {thing}</h1>
        <ol className="mt-6 list-decimal space-y-2 pl-5 text-base text-ink/85">
          <li>Choose your design below and tap <strong>Personalise</strong>.</li>
          <li>Fill in your details in 5 easy steps. You can preview it any time.</li>
          <li>At payment, enter your <strong>Raket order number</strong> instead of paying again.</li>
          <li>We check it (Mon–Sat, 8 AM–5 PM) and your {thing} link arrives by email.</li>
        </ol>
        <p className="mt-4 text-[13px] text-ink/70">Your Raket purchase covers the <strong>{pkg}</strong> package. Keep {pkg} selected in the editor.</p>
      </section>
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8" aria-label="Designs">
        {all === null && <p className="text-center text-ink/70">Loading designs…</p>}
        {all === 'offline' && <p role="alert" className="text-center text-ink/80">We could not load the designs. Please reload the page.</p>}
        {Array.isArray(all) && (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((d) => <li key={d.slug}><DesignCard design={d} /></li>)}
          </ul>
        )}
      </section>
    </div>
  );
}

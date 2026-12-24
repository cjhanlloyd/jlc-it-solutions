// /wedding-invitations, /debut-invitations, /birthday-invitations: one occasion's designs, what's included, wording samples and FAQ.
import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import DesignCard from './DesignCard';
import { NavLink } from './NavLink';
import { designsNow, fetchDesigns, type Design } from './designs-api';
import { OCCASION_PAGES, GUIDES, type OccasionKey } from './routes';
import { OCCASION_COPY } from './landing-content';
import { peso } from '../invitations/event-view';
import { MESSENGER_URL } from './home-content';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const primaryBtn = `inline-flex items-center justify-center gap-2 rounded-full bg-brand-700 px-7 py-3.5 text-sm font-semibold text-white hover:bg-brand-800 ${focusRing}`;
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';
const h2 = 'font-serif text-4xl font-semibold leading-tight text-ink sm:text-5xl';
const linkCls = `font-medium text-brand-700 underline underline-offset-4 ${focusRing}`;

export function SampleCard({ label, lines }: { label: string; lines: string[] }) {
  return (
    <figure className="rounded-card border border-gold-light bg-white p-6 shadow-card">
      <figcaption className={eyebrow}>{label}</figcaption>
      <blockquote className="mt-4 space-y-1 font-serif text-xl leading-snug text-ink">{lines.map((l) => <p key={l}>{l}</p>)}</blockquote>
    </figure>
  );
}

export default function OccasionPage({ occasion }: { occasion: OccasionKey }) {
  const meta = OCCASION_PAGES[occasion];
  const copy = OCCASION_COPY[occasion];
  const guide = GUIDES.find((g) => g.slug === copy.guide);
  const [designs, setDesigns] = React.useState<Design[] | null | 'offline'>(() => designsNow()?.filter((d) => d.productType === meta.productType) ?? null);
  React.useEffect(() => { fetchDesigns().then((all) => setDesigns(all.filter((d) => d.productType === meta.productType)), () => setDesigns('offline')); }, [meta.productType]);
  const list = Array.isArray(designs) ? designs : [];
  const from = list.length ? Math.min(...list.map((d) => d.fromPriceCentavos)) : null;

  return (
    <div className="bg-ivory font-sans text-ink select-text">
      <section className="border-b border-gold-light" aria-labelledby="occasion-title">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:px-8">
          <p className={eyebrow}>{copy.kicker}</p>
          <h1 id="occasion-title" className="mt-4 font-serif text-5xl font-semibold leading-[1.08] text-ink sm:text-6xl">{copy.h1}</h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ink/80">{copy.lead}</p>
          <p className="mt-5 text-sm font-semibold text-ink">{from !== null && <>From {peso(from)} · </>}Pay with GCash or Maya · RSVP included</p>
          <div className="mt-8"><a href="#designs" className={primaryBtn}>See the designs <ArrowRight className="h-4 w-4" aria-hidden="true" /></a></div>
        </div>
      </section>

      <section id="designs" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20 lg:px-8" aria-labelledby="designs-title">
        <h2 id="designs-title" className={`mb-10 text-center ${h2}`}>Choose your design</h2>
        {designs === null && <p className="text-center text-sm text-ink/80" role="status">Loading designs…</p>}
        {designs === 'offline' && <p className="text-center text-sm text-ink/80">We could not load the designs. Please check your connection and reload.</p>}
        {Array.isArray(designs) && designs.length === 0 && <p className="text-center text-sm text-ink/80">New designs are coming soon. <NavLink href="/designs" className={linkCls}>See all designs</NavLink></p>}
        <ul className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((d) => <li key={d.slug}><DesignCard design={d} /></li>)}
        </ul>
      </section>

      <section className="border-y border-gold-light bg-sand py-16 sm:py-20" aria-labelledby="features-title">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 id="features-title" className={`text-center ${h2}`}>What your invitation can show</h2>
          <ul className="mx-auto mt-10 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
            {copy.features.map((f) => (
              <li key={f} className="flex gap-3 rounded-card border border-gold-light bg-ivory p-5">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" /><span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8" aria-labelledby="wording-title">
        <h2 id="wording-title" className={`text-center ${h2}`}>{copy.wordingTitle}</h2>
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">{copy.samples.map((s) => <div key={s.label}><SampleCard {...s} /></div>)}</div>
        {guide && <p className="mt-8 text-center"><NavLink href={`/guides/${guide.slug}`} className={linkCls}>More wording samples in our guide</NavLink></p>}
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-6 lg:px-8" aria-labelledby="faq-title">
        <h2 id="faq-title" className={`text-center ${h2}`}>Questions</h2>
        <dl className="mt-10 divide-y divide-gold-light border-y border-gold-light">
          {copy.faqs.map((f) => (
            <div key={f.q} className="py-5">
              <dt className="font-semibold text-ink">{f.q}</dt>
              <dd className="mt-2 text-ink/80">{f.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-center text-sm"><NavLink href="/#how" className={linkCls}>How ordering and payment work</NavLink> · <a href={MESSENGER_URL} target="_blank" rel="noopener noreferrer" className={linkCls}>Chat with us on Messenger</a></p>
      </section>
    </div>
  );
}

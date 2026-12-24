// /promo-pages: the Promo Pages storefront. Hero, how it works, the four designs, launch prices, FAQ.
import React from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import DesignCard from './DesignCard';
import { NavLink } from './NavLink';
import { designsNow, fetchDesigns, type Design } from './designs-api';
import { fetchSite } from './site-api';
import { isPromo } from './design-filter';
import { peso } from '../invitations/event-view';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const primaryBtn = `inline-flex items-center justify-center gap-2 rounded-full bg-brand-700 px-7 py-3.5 text-sm font-semibold text-white hover:bg-brand-800 ${focusRing}`;
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';
const h2 = 'font-serif text-4xl font-semibold leading-tight text-ink sm:text-5xl';

const STEPS = [
  { title: 'Pick a design', body: 'Choose a seasonal look, then add your business name, greeting and promo end date.' },
  { title: 'Add your products', body: 'List what you sell with photos, prices, a promo code and how customers pay you.' },
  { title: 'Share one link', body: 'Post the link or QR code. Customers browse and send you an order or reservation.' },
];
const PLANS = [
  { name: 'Standard', price: 49900, items: ['Up to 12 products', 'Orders and reservations', 'Promo code and sale prices', 'Orders dashboard and CSV', 'QR code and share links', 'Live up to 45 days'] },
  { name: 'Premium', price: 99900, items: ['Up to 40 products', 'Everything in Standard', 'Custom colours and fonts', 'Insights by product', 'Live up to 75 days'] },
];
const FALLBACK_FAQS = [
  { q: 'What is a Promo Page?', a: 'A greeting page for your business with your products on it. You share one link and customers send you orders or reservations.' },
  { q: 'How do customers pay?', a: 'Customers pay you directly, not us. We never handle money for your products.' },
  { q: 'How long does a Promo Page stay online?', a: 'Standard stays live up to 45 days and Premium up to 75 days, ending on your promo end date.' },
];

export default function PromoPagesPage() {
  const [designs, setDesigns] = React.useState<Design[] | null | 'offline'>(() => designsNow()?.filter(isPromo) ?? null);
  const [faqs, setFaqs] = React.useState(FALLBACK_FAQS);
  React.useEffect(() => { fetchDesigns().then((all) => setDesigns(all.filter(isPromo)), () => setDesigns('offline')); }, []);
  React.useEffect(() => { fetchSite().then((s) => s.promoFaqs.length && setFaqs(s.promoFaqs), () => {}); }, []);
  const list = Array.isArray(designs) ? designs : [];

  return (
    <div className="bg-ivory font-sans text-ink select-text">
      <section className="border-b border-gold-light" aria-labelledby="promo-title">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <p className={eyebrow}>Promo Pages</p>
          <h1 id="promo-title" className="mt-5 font-serif text-5xl font-semibold leading-[1.05] text-ink sm:text-6xl">Season's greetings that sell</h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-ink/80">A greeting page for your business with your products and offers. Customers open one link, browse, and send you an order or reservation. They pay you directly.</p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <NavLink href="#designs" className={primaryBtn}>See the designs <ArrowRight className="h-4 w-4" aria-hidden="true" /></NavLink>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8" aria-labelledby="promo-how">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className={eyebrow}>Simple from start to share</p>
          <h2 id="promo-how" className={`mt-3 ${h2}`}>How it works</h2>
        </div>
        <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-card border border-gold-light bg-white p-7">
              <span className="font-serif text-5xl font-semibold leading-none text-gold" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="mt-5 font-serif text-2xl font-semibold text-ink"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/80">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="designs" className="scroll-mt-20 border-y border-gold-light bg-sand py-20" aria-labelledby="promo-designs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className={eyebrow}>The designs</p>
            <h2 id="promo-designs" className={`mt-3 ${h2}`}>Pick your season</h2>
          </div>
          {designs === null && <p className="text-center text-sm text-ink/80" role="status">Loading designs…</p>}
          {designs === 'offline' && <p className="text-center text-sm text-ink/80">We could not load the designs. Please check your connection and reload.</p>}
          {Array.isArray(designs) && list.length === 0 && <p className="text-center text-sm text-ink/80">New designs are coming soon. Please check back later.</p>}
          {list.length > 0 && (
            <ul className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {list.map((d) => <li key={d.slug}><DesignCard design={d} /></li>)}
            </ul>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-20 sm:px-6" aria-labelledby="promo-price">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className={eyebrow}>One price, no add-ons</p>
          <h2 id="promo-price" className={`mt-3 ${h2}`}>Launch prices</h2>
        </div>
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {PLANS.map((p) => (
            <li key={p.name} className="rounded-card border border-gold-light bg-white p-7 shadow-card">
              <h3 className="font-serif text-2xl font-semibold text-ink">{p.name}</h3>
              <p className="mt-2 text-sm text-ink/80">Launch price</p>
              <p className="font-serif text-4xl font-semibold text-ink">{peso(p.price)}</p>
              <ul className="mt-5 space-y-2">
                {p.items.map((t) => <li key={t} className="flex gap-2 text-sm text-ink"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />{t}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-gold-light bg-sand py-20" aria-labelledby="promo-faq">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className={eyebrow}>Good to know</p>
            <h2 id="promo-faq" className={`mt-3 ${h2}`}>Questions, answered</h2>
          </div>
          <div className="divide-y divide-gold-light border-y border-gold-light">
            {faqs.map((f) => (
              <details key={f.q} className="group">
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-serif text-2xl font-semibold text-ink [&::-webkit-details-marker]:hidden ${focusRing}`}>
                  {f.q}
                  <Plus className="h-5 w-5 shrink-0 text-brand-700 transition-transform group-open:rotate-45" aria-hidden="true" />
                </summary>
                <p className="pb-6 text-base leading-relaxed text-ink/80">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

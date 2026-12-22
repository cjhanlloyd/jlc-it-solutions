// /guides and /guides/<slug>: wording guides with samples, each ending at its occasion's designs.
import { ArrowRight } from 'lucide-react';
import { NavLink } from './NavLink';
import { GUIDES, OCCASION_PAGES } from './routes';
import { GUIDE_BODIES, OCCASION_COPY } from './landing-content';
import { SampleCard } from './OccasionPage';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const primaryBtn = `inline-flex items-center justify-center gap-2 rounded-full bg-brand-700 px-7 py-3.5 text-sm font-semibold text-white hover:bg-brand-800 ${focusRing}`;
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';
const linkCls = `font-medium text-brand-700 underline underline-offset-4 ${focusRing}`;
const shortTitle = (t: string) => t.replace(/ \| JLC Solutions$/, '');

export function GuidesIndex() {
  return (
    <div className="bg-ivory font-sans text-ink">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <p className={`text-center ${eyebrow}`}>Guides</p>
        <h1 className="mt-4 text-center font-serif text-5xl font-semibold text-ink">Invitation guides and wording samples</h1>
        <ul className="mt-12 space-y-4">
          {GUIDES.map((g) => (
            <li key={g.slug}>
              <NavLink href={`/guides/${g.slug}`} className={`block rounded-card border border-gold-light bg-white p-6 shadow-card hover:border-gold ${focusRing}`}>
                <span className="block font-serif text-2xl font-semibold text-ink">{shortTitle(g.title)}</span>
                <span className="mt-2 block text-sm text-ink/80">{g.description}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function GuidePage({ slug }: { slug: string }) {
  const meta = GUIDES.find((g) => g.slug === slug);
  const body = GUIDE_BODIES[slug];
  if (!meta || !body) return null; // routeFor only sends known slugs here
  const occasion = OCCASION_PAGES[meta.occasion];
  return (
    <div className="bg-ivory font-sans text-ink select-text">
      <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <nav aria-label="Breadcrumb" className="text-sm text-ink/80"><NavLink href="/guides" className={linkCls}>Guides</NavLink></nav>
        <h1 className="mt-4 font-serif text-5xl font-semibold leading-[1.08] text-ink">{body.h1}</h1>
        <p className="mt-6 text-lg leading-relaxed text-ink/80">{body.intro}</p>
        {body.sections.map((s) => (
          <section key={s.h} className="mt-12">
            <h2 className="font-serif text-3xl font-semibold text-ink">{s.h}</h2>
            {s.p?.map((t) => <p key={t} className="mt-4 leading-relaxed text-ink/80">{t}</p>)}
            {s.list && <ul className="mt-4 list-disc space-y-2 pl-6 text-ink/80">{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
            {s.samples && <div className="mt-6 grid grid-cols-1 gap-4">{s.samples.map((x) => <div key={x.label}><SampleCard {...x} /></div>)}</div>}
          </section>
        ))}
        <aside className="mt-16 rounded-card border border-gold-light bg-sand p-8 text-center">
          <p className="font-serif text-2xl font-semibold text-ink">Put your wording on a digital invitation</p>
          <p className="mt-2 text-ink/80">Pick a design, paste your wording and share one link. Guests RSVP on the page.</p>
          <div className="mt-6"><NavLink href={`/${occasion.path}`} className={primaryBtn}>See {OCCASION_COPY[meta.occasion].kicker.toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden="true" /></NavLink></div>
        </aside>
      </article>
    </div>
  );
}

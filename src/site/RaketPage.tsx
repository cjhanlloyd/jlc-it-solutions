// /raket?t=<template>: where buyers of a JLC Canva template on Raket.ph land from the optional last page of their PDF.
// It shows the interactive website version of the design they bought, and the RAKET10 code.
import React from 'react';
import DesignCard from './DesignCard';
import { NavLink } from './NavLink';
import { designsNow, fetchDesigns, type Design } from './designs-api';
import { RAKET_CODE, raketPick } from '../invitations/raket';

const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';
const INVITATION = ['Guests RSVP on the page, and you see who is coming', 'Map to the venue and a live countdown', 'Photo gallery, and you can edit it any time', 'One link to share on Messenger, Viber or email'];
const PROMO = ['Customers order or book right on the page', 'Your products, prices and map in one link', 'A live countdown for your sale', 'Edit it any time'];

export default function RaketPage() {
  const t = React.useMemo(() => new URLSearchParams(window.location.search).get('t'), []);
  const [all, setAll] = React.useState<Design[] | null | 'offline'>(designsNow);
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { fetchDesigns().then(setAll, () => setAll('offline')); }, []);
  const { match, more, promo } = raketPick(Array.isArray(all) ? all : [], t);
  const list = match ? [match, ...more] : more;

  return (
    <div className="bg-ivory font-sans text-ink select-text">
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <p className={eyebrow}>For Raket.ph template buyers</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight sm:text-5xl">
          {promo ? 'Turn your poster into a page customers can order from' : 'Your invitation, now interactive'}
        </h1>
        <p className="mt-4 text-base text-ink/85">
          {promo ? 'Your Canva pack is a picture. A JLC promo page is a live link that does the selling for you.'
            : 'Your Canva template is a picture. The interactive version of the same design is a live link your guests open:'}
        </p>
        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-base text-ink/85">{(promo ? PROMO : INVITATION).map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-700/20 bg-white p-4">
          <p className="text-base">Use code <strong className="font-mono text-lg tracking-wider">{RAKET_CODE}</strong> at checkout for 10% off.</p>
          <button type="button" className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-100"
            onClick={() => navigator.clipboard?.writeText(RAKET_CODE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}>
            {copied ? 'Copied' : 'Copy code'}
          </button>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8" aria-label="Designs">
        {all === null && <p className="text-center text-ink/70">Loading designs…</p>}
        {all === 'offline' && <p role="alert" className="text-center text-ink/80">We could not load the designs. Please reload the page.</p>}
        {Array.isArray(all) && (
          <>
            {match && <h2 className="mb-4 font-serif text-2xl font-semibold">The same design, interactive</h2>}
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((d) => <li key={d.slug}><DesignCard design={d} /></li>)}
            </ul>
            <p className="mt-8 text-center">
              <NavLink href={promo ? '/promo-pages' : '/designs'} className="font-semibold text-brand-700 underline underline-offset-4">
                {promo ? 'See all promo page designs' : 'See all invitation designs'}
              </NavLink>
            </p>
          </>
        )}
      </section>
    </div>
  );
}

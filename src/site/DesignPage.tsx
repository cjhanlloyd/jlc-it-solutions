// /designs/<slug>: the design details page. Title, a fixed-height sample (full sample opens full screen), the package and price, Personalise.
import React from 'react';
import { ArrowLeft, ArrowRight, Check, Expand } from 'lucide-react';
import InvitationView from '../invitations/InvitationView';
import GuestPreview from '../invitations/editor/GuestPreview';
import { sampleStyle } from '../../shared/invitation-style';
import { useInvitationFonts } from '../invitations/kit';
import { formOf } from '../invitations/forms';
import { occasionLabel } from '../invitations/occasions';
import { pickPackage, type Package } from '../../shared/packages';
import { track } from './track';
import { designsNow, fetchDesigns, type Design } from './designs-api';
import { includeDetail } from './home-content';
import { PremiumBadge, sampleOf } from './DesignCard';
import { isPremium } from './design-tier';
import { NavLink } from './NavLink';
import PricingCompare from './PricingCompare';
import PriceTag from './PriceTag';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const primaryBtn = `inline-flex items-center justify-center gap-2 rounded-full bg-brand-700 px-8 py-4 text-base font-semibold text-white shadow-card hover:bg-brand-800 ${focusRing}`;
const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em] text-brand-700';

/** The ready-made package to show first, or a made-to-order one when the design has no ready-made package. */
const firstPackage = (packages: Package[]) => pickPackage(packages) ?? packages[0] ?? null;

function BackLink() {
  return (
    <NavLink href="/designs" className={`inline-flex items-center gap-1 rounded text-sm font-medium text-brand-700 hover:underline ${focusRing}`}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to designs
    </NavLink>
  );
}

function PackageBody({ p, launch }: { p: Package; launch: boolean }) {
  return (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-serif text-xl font-semibold">{p.name}</span>
        <PriceTag launch={launch} price={p.priceCentavos} list={p.listPriceCentavos} />
      </span>
      {p.kind === 'custom' && <span className="mt-1 inline-block rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold text-ink">Made to order</span>}
      {p.inclusions.length > 0 && (
        <ul className="mt-2 space-y-1">
          {p.inclusions.map((i) => (
            <li key={i} className="flex gap-2 text-sm text-ink/80">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
              <span>{i}{includeDetail(i) && <span className="block text-[13px] text-ink/70">{includeDetail(i)}</span>}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:px-8" role="status" aria-label="Loading design">
      <span className="sr-only">Loading design…</span>
      <div className="space-y-4 motion-safe:animate-pulse">
        <div className="h-4 w-24 rounded bg-sand" />
        <div className="h-12 w-3/4 rounded bg-sand" />
        <div className="h-4 w-full rounded bg-sand" />
        <div className="h-4 w-5/6 rounded bg-sand" />
        <div className="h-14 w-48 rounded-full bg-sand" />
      </div>
      <div className="h-[60vh] rounded-card bg-sand motion-safe:animate-pulse" />
    </div>
  );
}

export default function DesignPage({ slug }: { slug: string }) {
  useInvitationFonts();
  const cached = designsNow()?.find((x) => x.slug === slug) ?? null; // already fetched by the loading screen: no skeleton flash
  const [design, setDesign] = React.useState<Design | null | 'missing' | 'offline'>(cached);
  const [schemeName, setSchemeName] = React.useState(cached?.colorSchemes[0]?.name ?? '');
  const [full, setFull] = React.useState(false);
  const [pkgKey, setPkgKey] = React.useState(cached ? firstPackage(cached.packages)?.key ?? '' : '');
  const [all, setAll] = React.useState<Design[]>(() => designsNow() ?? []);

  const load = React.useCallback((alive: () => boolean = () => true) => {
    if (!designsNow()?.some((x) => x.slug === slug)) setDesign(null);
    fetchDesigns().then((all) => {
      if (!alive()) return;
      setAll(all);
      const d = all.find((x) => x.slug === slug);
      setDesign(d ?? 'missing');
      if (!d) { document.title = 'Design not found | JLC Solutions'; return; }
      setSchemeName(d.colorSchemes[0]?.name ?? '');
      setPkgKey(firstPackage(d.packages)?.key ?? '');
      track('view_item', d, firstPackage(d.packages)?.priceCentavos);
      document.title = `${d.name} | JLC Solutions`;
      document.querySelector('meta[name="description"]')?.setAttribute('content',
        d.description.trim() || `${occasionLabel(d.productType)} invitation design — personalise it, scan to pay, share one link.`);
    }, () => { if (alive()) setDesign('offline'); });
  }, [slug]);
  React.useEffect(() => {
    let alive = true;
    load(() => alive);
    return () => { alive = false; };
  }, [load]);

  if (design === null) return <div className="bg-ivory"><Skeleton /></div>;
  if (design === 'missing' || design === 'offline') {
    return (
      <div className="bg-ivory px-4 py-24 text-center font-sans text-ink">
        <div className="mx-auto max-w-md rounded-card border border-gold-light bg-white p-10 shadow-card">
          <h1 className="font-serif text-4xl font-semibold leading-tight">
            {design === 'missing' ? "We couldn't find that design" : "We couldn't load this design"}
          </h1>
          <div className="mx-auto mt-5 h-px w-16 bg-gold" aria-hidden="true" />
          <p className="mt-5 text-sm text-ink/80">
            {design === 'missing' ? 'It may have been retired. Have a look at the rest of the collection.' : 'Please check your connection and try again.'}
          </p>
          <div className="mt-8 flex flex-col items-center gap-4">
            {design === 'offline' && <button type="button" onClick={() => load()} className={primaryBtn}>Try again</button>}
            {design === 'missing'
              ? <NavLink href="/designs" className={primaryBtn}>Browse designs</NavLink>
              : <BackLink />}
          </div>
        </div>
      </div>
    );
  }

  const scheme = design.colorSchemes.find((s) => s.name === schemeName) ?? design.colorSchemes[0];
  const pkg = pickPackage(design.packages, pkgKey) ?? design.packages[0] ?? null;
  const custom = pkg?.kind === 'custom';
  const orderable = formOf(design.productType) !== null;
  const preview = scheme && <InvitationView layoutKey={design.layoutKey} scheme={scheme} details={sampleOf(design)} photos={design.samplePhotos ?? []} style={sampleStyle(design.samplePhotos?.length ?? 0)} />;

  const price = pkg?.priceCentavos ?? design.priceCentavos;
  const personaliseHref = orderable && pkg ? `/designs/${encodeURIComponent(design.slug)}/customise?package=${encodeURIComponent(pkg.key)}` : null;

  return (
    <div className="bg-ivory font-sans text-ink select-text">
      {/* DOM order head → sample → price is the mobile reading order; on lg the sample spans both rows of column 2. */}
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:px-8">
        <div className="lg:col-start-1 lg:row-start-1">
          <BackLink />
          <p className={`mt-6 flex items-center gap-3 sm:mt-8 ${eyebrow}`}>{occasionLabel(design.productType)} {design.productType === 'promo_page' ? 'page' : 'invitation'}{isPremium(design) && <PremiumBadge />}</p>
          <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight sm:text-6xl">{design.name}</h1>
          <div className="mt-5 h-px w-16 bg-gold" aria-hidden="true" />
          {design.description.trim() && <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-ink/80">{design.description}</p>}
        </div>

        <section aria-label={`Sample of ${design.name}`} className="lg:col-start-2 lg:row-span-2 lg:row-start-1" data-nosnippet>
          <div className="lg:sticky lg:top-28">
            {/* A fixed-height teaser with no scrolling inside it; the full sample opens full screen. */}
            <div className="relative h-[55svh] max-h-[560px] overflow-hidden rounded-card border border-gold-light bg-white shadow-card lg:h-[calc(100vh-14rem)] lg:max-h-none">
              <div className="pointer-events-none select-none" aria-hidden="true" inert>{preview}</div>
              <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-white via-white/90 to-transparent px-4 pb-4 pt-16">
                <button type="button" onClick={() => setFull(true)} className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-gold bg-white px-5 text-sm font-semibold text-ink shadow-card hover:bg-sand ${focusRing}`}>
                  <Expand className="h-4 w-4" aria-hidden="true" /> See the full sample
                </button>
              </div>
            </div>
            {design.colorSchemes.length > 1 && (
              <fieldset className="mt-6">
                <legend className="text-sm font-semibold">Colour scheme: <span className="font-normal">{scheme?.name}</span></legend>
                <div className="mt-3 flex flex-wrap gap-3">
                  {design.colorSchemes.map((s) => (
                    <label key={s.name} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border bg-white py-1.5 pl-1.5 pr-4 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-700 ${s.name === scheme?.name ? 'border-brand-700 ring-1 ring-brand-700' : 'border-gold-light hover:border-gold'}`}>
                      <input type="radio" name="scheme" value={s.name} checked={s.name === scheme?.name} onChange={() => setSchemeName(s.name)} className="sr-only" />
                      <span className="h-7 w-7 shrink-0 rounded-full border border-ink/20" aria-hidden="true"
                        style={{ background: `conic-gradient(${s.primary} 0 50%, ${s.accent} 0 75%, ${s.background} 0)` }} />
                      {s.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        </section>

        <section aria-label="Price and package" className="lg:col-start-1 lg:row-start-2">
          {pkg && (design.packages.length > 1
            ? (
              <fieldset>
                <legend className="text-sm font-semibold">Choose a package</legend>
                <div className="mt-3 grid gap-3">
                  {design.packages.map((p) => (
                    <label key={p.key} className={`block cursor-pointer rounded-card border bg-white p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-700 ${p.key === pkg.key ? 'border-brand-700 ring-1 ring-brand-700' : 'border-gold-light hover:border-gold'}`}>
                      <input type="radio" name="package" value={p.key} checked={p.key === pkg.key} onChange={() => setPkgKey(p.key)} className="sr-only" />
                      <PackageBody p={p} launch={design.productType === 'promo_page'} />
                    </label>
                  ))}
                </div>
              </fieldset>
            )
            : <div className="rounded-card border border-gold-light bg-white p-4"><PackageBody p={pkg} launch={design.productType === 'promo_page'} /></div>)}
          <p className="mt-3 text-sm text-ink/80">{custom ? 'Made to order — our designer creates it after your payment is verified' : 'One-time payment · scan to pay with your preferred app'}</p>

          <div className="mt-8">
            {personaliseHref ? (
              <NavLink href={personaliseHref} className={`${primaryBtn} w-full sm:w-auto`}>
                Personalise this design <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </NavLink>
            ) : (
              <>
                <button type="button" disabled className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-full bg-sand px-8 py-4 text-base font-semibold text-ink/70 sm:w-auto">Personalise this design</button>
                <p className="mt-3 text-sm text-ink/80">
                  This design can't be ordered online yet — <NavLink href="/contact" className={`font-semibold text-brand-700 underline ${focusRing}`}>contact us</NavLink>
                </p>
              </>
            )}
            {!custom && <p className="mt-3 text-sm text-ink/80">Add your details next. You can preview your invitation any time before you pay.</p>}
          </div>
        </section>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"><PricingCompare designs={all} /></div>
      {personaliseHref && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gold-light bg-white/95 px-4 py-3 shadow-card backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
            <PriceTag launch={design.productType === 'promo_page'} price={price} list={pkg?.listPriceCentavos} />
            <NavLink href={personaliseHref} className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-full bg-brand-700 px-6 text-sm font-semibold text-white hover:bg-brand-800 ${focusRing}`}>
              Personalise <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          </div>
        </div>
      )}
      {full && <GuestPreview title={`Sample: ${design.name}`} onClose={() => setFull(false)}>{preview}</GuestPreview>}
    </div>
  );
}

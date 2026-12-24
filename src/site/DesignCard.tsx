// A design in a grid: its preview (image, or a scaled live render of the sample), name, occasion and price; the whole card links to /designs/<slug>.
import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Design } from './designs-api';
import { NavLink } from './NavLink';
import { useInvitationFonts } from '../invitations/kit';
import { formOf } from '../invitations/forms';
import { occasionLabel } from '../invitations/occasions';
import { isPremium } from './design-tier';
import PriceTag from './PriceTag';
import { fromList } from '../../shared/packages';
import { sampleStyle } from '../../shared/invitation-style';
import { PROMO_SAMPLES, sampleItemsFor } from '../../shared/promo-samples';
import Shop, { SHOP_VIEW } from '../promo/Shop';
import { bestDeal } from '../promo/cart';

const loadView = () => import('../invitations/InvitationView');
const InvitationView = React.lazy(loadView);
/** Start downloading the live-preview code early (pages that show previews call it on mount, alongside their design list). */
export const preloadLivePreview = () => { loadView().catch(() => {}); };

// Same normalising the customiser preview does, so layouts get a complete details object.
const sampleOf = (d: { productType: string; sampleDetails: any }) => {
  const f = formOf(d.productType);
  return f ? f.preview(f.toDraft(d.sampleDetails), f.toDraft(d.sampleDetails)) : d.sampleDetails;
};

// What a public sample of a design renders; a Promo Page design also gets its sample business's logo, cover and products.
// business=false leaves out the logo and cover: the editor must not show a made-up business's branding to a customer.
export function promoSampleView(design: Pick<Design, 'productType' | 'layoutKey' | 'sampleDetails' | 'samplePhotos'>, business = true) {
  const promo = design.productType === 'promo_page';
  const sample = promo ? PROMO_SAMPLES[design.layoutKey as keyof typeof PROMO_SAMPLES] : undefined;
  // A promo sample also gets its products' best deal, as a customer's page does, so offer figures are not empty.
  const base = promo ? { ...sampleOf(design), bestDeal: bestDeal(sampleItemsFor(design.layoutKey)) } : sampleOf(design);
  const details = sample && business ? { ...base, logo: sample.logo } : base;
  const photos = design.samplePhotos?.length ? design.samplePhotos : sample && business ? [sample.cover] : [];
  const rsvpSlot = promo ? <Shop slug="preview" items={sampleItemsFor(design.layoutKey)} details={details} orderingOpen hasPromoCode={false} preview view={SHOP_VIEW[design.layoutKey]} /> : undefined;
  return { details, photos, style: sampleStyle(photos.length), rsvpSlot };
}

// "From" when the price depends on the package chosen.
export const hasFrom = (d: Design) => d.packages.filter((p) => p.kind === 'template').length > 1 || d.packages.some((p) => p.kind === 'custom');

// Gold-on-ink pill (about 10:1 contrast).
export const PremiumBadge = ({ className = '' }: { className?: string }) => (
  <span className={`rounded-full bg-ink/90 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-gold-light ${className}`}>Premium</span>
);

const RENDER_WIDTH = 400; // the layout renders at phone width, then scales to the frame

// eager: mount now (the hero showcase passes it for the visible slide and its neighbours, which a horizontal scroller hides from the observer).
export function LivePreview({ design, eager = false, business = true }: { design: Design; eager?: boolean; business?: boolean }) {
  useInvitationFonts();
  const ref = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0);
  // Mount the heavy live render only once the card is near the viewport (mounts at once without IntersectionObserver).
  const [near, setNear] = React.useState(typeof IntersectionObserver === 'undefined');
  React.useEffect(() => {
    if (near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '200px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [near]);
  React.useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / RENDER_WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scheme = design.colorSchemes[0];
  return (
    <>
      <span className="sr-only">{design.name} invitation design</span>
      <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true" inert data-nosnippet>
        {(near || eager) && scale > 0 && scheme && (
          <div style={{ width: RENDER_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <React.Suspense fallback={null}>
              <InvitationView layoutKey={design.layoutKey} scheme={scheme} {...promoSampleView(design, business)} />
            </React.Suspense>
          </div>
        )}
      </div>
    </>
  );
}

export default function DesignCard({ design, heading: Heading = 'h3' }: { design: Design; heading?: 'h2' | 'h3' }) {
  const href = `/designs/${encodeURIComponent(design.slug)}`;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-gold-light bg-white shadow-card transition duration-300 hover:shadow-lg motion-safe:hover:-translate-y-1 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-brand-700">
      {/* Square on phones (about half the screen), so the next card shows sooner. */}
      <div className="relative aspect-square overflow-hidden bg-sand sm:aspect-[4/5]">
        {design.previewImages[0]
          ? <img src={design.previewImages[0]} alt={`${design.name} invitation design`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]" />
          : <LivePreview design={design} />}
      </div>
      <div className="relative flex flex-1 flex-col gap-1 border-t border-gold-light p-5">
        {/* Beside the occasion, clear of the preview, so it never covers or touches the design. */}
        <p className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">{occasionLabel(design.productType)}{isPremium(design) && <PremiumBadge />}</p>
        <Heading className="font-serif text-2xl font-semibold leading-tight text-ink">
          {/* The ::after covers the whole card, so a click anywhere opens the design. */}
          <NavLink href={href} className="after:absolute after:inset-0 focus-visible:outline-none">{design.name}</NavLink>
        </Heading>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
          <PriceTag launch={design.productType === 'promo_page'} from={hasFrom(design)} price={design.fromPriceCentavos} list={fromList(design.packages)} />
          <span className="inline-flex min-h-11 items-center gap-1 rounded-full bg-brand-700 px-5 text-sm font-semibold text-white group-hover:bg-brand-800" aria-hidden="true">
            View design <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </article>
  );
}

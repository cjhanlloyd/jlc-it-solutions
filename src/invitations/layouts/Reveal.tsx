// The Reveal: a dark tech-launch hero over a glowing stage with turning light rays; the cover photo is veiled until the visitor taps Discover more
// or scrolls it into view, then unblurs with a light sweep (all in the Reveal block of invitations.css).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { longDate, schemeVars } from '../parts';
import { coverFor, fontPair, type CoverShown } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';
import { offerText } from '../../promo/ScratchCard';

// Reveal on scroll once 60% of the stage is in view; never before the visitor has scrolled.
export const revealOnScroll = (ratio: number, scrolled: boolean) => scrolled && ratio >= 0.6;

function Stage({ d, cover }: { d: PromoView; cover: CoverShown | null }) {
  const [shown, setShown] = useState(!!d.ended); // client-only after the first paint, so the server markup stays veiled
  const stage = useRef<HTMLElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const byButton = useRef(false);
  useEffect(() => {
    if (shown) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(true);
    // Armed by the visitor's scrolling, so a stage already in view on load (or under the opening scene) is not revealed unseen
    const onScroll = () => { const r = stage.current!.getBoundingClientRect(); if (revealOnScroll((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height, true)) setShown(true); };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, [shown]);
  useEffect(() => { if (shown && byButton.current) note.current?.focus(); }, [shown]); // the button is gone, so keep keyboard focus on the offer
  const { big, small } = offerText(d.ended ? { ...d, bestDeal: undefined, hasPromoCode: false } : d); // an ended promo has no offer to tease
  return (
    <section id="reveal" ref={stage} className="rv-stage" data-shown={shown} aria-label="Reveal">
      <div className="rv-rays" aria-hidden="true" />
      <div className="rv-frame">
        {cover ? <img src={cover.url} alt="" style={{ objectPosition: `${cover.x}% ${cover.y}%`, transformOrigin: `${cover.x}% ${cover.y}%`, '--z': cover.zoom } as CSSProperties} /> : <div className="rv-panel">{d.logo ? <img src={d.logo} alt={`${d.businessName} logo`} /> : Array.from(d.businessName)[0]?.toUpperCase()}</div>}
      </div>
      <div ref={note} className="rv-note" tabIndex={-1} aria-hidden={!shown}><strong>{big}</strong><span>{small}</span></div>
      {!shown && <button type="button" className="btn btn-solid" onClick={() => { byButton.current = true; setShown(true); }}>Discover more</button>}
    </section>
  );
}

export default function Reveal({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className={`inv pr rv${d.ended ? ' rv-over' : ''}${fontPair(style) ? ' rv-own-font' : ''}`} style={schemeVars(scheme, style)}>
      <header className="pr-hero">
        <p className="pr-eyebrow">{d.ended ? 'Promo ended' : 'Coming soon'}</p>
        <h1 className="pr-headline">{d.headline}</h1>
        <p className="pr-business">{d.businessName}</p>
        {d.message && <p className="pr-message">{d.message}</p>}
        <p className="pr-until">Until {longDate(d.eventDate)}</p>
        <CtaButton d={d} target={d.cta === 'discover' ? '#reveal' : undefined} />
      </header>
      <Stage d={d} cover={cover} />
      <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

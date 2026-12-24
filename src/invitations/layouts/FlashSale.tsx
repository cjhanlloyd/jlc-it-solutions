// Flash Sale: high energy. A ticker tape across the top (only while the sale is on), a giant stacked "Flash sale" over a slowly
// turning sunburst (the deal itself stays the scratch card's surprise), a countdown in hard-edged blocks, a scratch-to-reveal offer card and a scrolling strip of products.
import type { LayoutProps } from '.';
import { Countdown, Cover, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';
import ScratchCard from '../../promo/ScratchCard';

export default function FlashSale({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  const tape = ['Flash sale', `Ends ${longDate(d.eventDate)}`, 'Scratch to reveal your offer', d.businessName];
  return (
    <main className={`inv pr fs${d.ended ? ' fs-over' : ''}`} style={schemeVars(scheme, style)}>
      {!d.ended && <div className="fs-ticker" aria-hidden="true"><div className="fs-ticker-run">{[0, 1].map((n) => tape.map((t, i) => <span key={`${n}-${i}`}>{t}</span>))}</div></div>}
      <header {...heroAttrs('pr-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        <div className="fs-burst" aria-hidden="true" />
        {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
        <p className="fs-big" aria-hidden="true">{d.ended ? 'Sale ended' : 'Flash sale'}</p>
        <h1 className="pr-headline">{d.headline}</h1>
        <p className="pr-business">{d.businessName}</p>
        {d.message && <p className="pr-message">{d.message}</p>}
        <p className="pr-until">Until {longDate(d.eventDate)}</p>
        <Countdown details={{ eventDate: d.eventDate, eventTime: d.eventTime || '23:59' }} className="pr-countdown" />
        <CtaButton d={d} target={d.cta === 'claim' ? '#claim' : undefined} />
      </header>
      <ScratchCard d={d} />
      <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

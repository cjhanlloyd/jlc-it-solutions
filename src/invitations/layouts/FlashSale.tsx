// Flash Sale: loud sans type, a giant discount figure, a scratch-to-reveal offer card and a scrolling strip of products.
import type { LayoutProps } from '.';
import { Countdown, Cover, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';
import ScratchCard, { offerText } from '../../promo/ScratchCard';

export default function FlashSale({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  const { big } = offerText(d);
  return (
    <main className="inv pr fs" style={schemeVars(scheme, style)}>
      <header {...heroAttrs('pr-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
        <p className="pr-eyebrow">Flash sale</p>
        <h1 className="pr-headline">{d.headline}</h1>
        {big !== d.headline && <p className="fs-big" aria-hidden="true">{big}</p>}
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

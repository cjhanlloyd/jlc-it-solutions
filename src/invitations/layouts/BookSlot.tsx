// Book a Slot: the hero is an appointment card (business name, headline, address, "Pick a service below"); products are a reserve-first service list.
import type { LayoutProps } from '.';
import { Countdown, Cover, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';

export default function BookSlot({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr bk" style={schemeVars(scheme, style)}>
      <header {...heroAttrs('pr-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
        <p className="pr-business bk-tab">{d.businessName}</p>
        <h1 className="pr-headline">{d.headline}</h1>
        {d.address && <p className="bk-where">{d.address}</p>}
        {d.message && <p className="pr-message">{d.message}</p>}
        <p className="pr-until">Book by {longDate(d.eventDate)}</p>
        <Countdown details={{ eventDate: d.eventDate, eventTime: d.eventTime || '23:59' }} className="pr-countdown" />
        <p className="bk-pick">Pick a service below</p>
        <CtaButton d={d} />
      </header>
      <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
      <section id="shop" className="pr-shop" aria-label="Services">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

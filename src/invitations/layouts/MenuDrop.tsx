// Menu Drop: the hero is a menu board (business name as the title, a "Fresh today" strip); products are a swipeable deck of flip cards.
import type { LayoutProps } from '.';
import { Countdown, Cover, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';

export default function MenuDrop({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr md2" style={schemeVars(scheme, style)}>
      <header {...heroAttrs('pr-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
        <p className="pr-business md2-title">{d.businessName}</p>
        <p className="md2-fresh" aria-hidden="true">Fresh today</p>
        <h1 className="pr-headline">{d.headline}</h1>
        {d.message && <p className="pr-message">{d.message}</p>}
        <p className="pr-until">Until {longDate(d.eventDate)}</p>
        <Countdown details={{ eventDate: d.eventDate, eventTime: d.eventTime || '23:59' }} className="pr-countdown" />
        <CtaButton d={d} />
      </header>
      <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

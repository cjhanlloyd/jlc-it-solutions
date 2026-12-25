// Book a Slot: calm and airy for salons and studios. A soft aura with a salon arch (or the cover photo) behind an appointment card:
// the business, headline, a calendar date block for the last booking day and a ticket stub with the call to book;
// services as a numbered list with Reserve buttons (all in the Book a Slot block of invitations.css).
import type { LayoutProps } from '.';
import { Countdown, Cover, formatDate, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';

export default function BookSlot({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  const on = (o: Intl.DateTimeFormatOptions) => formatDate(d.eventDate, o);
  return (
    <main className="inv pr bk" style={schemeVars(scheme, style)}>
      <header {...heroAttrs('pr-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        <div className="bk-aura" aria-hidden="true"><i /><i /></div>
        <div className="bk-card">
          <div className="bk-main">
            {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
            <p className="pr-business">{d.businessName}</p>
            <h1 className="pr-headline">{d.headline}</h1>
            {d.message && <p className="pr-message">{d.message}</p>}
            <div className="bk-when">
              <div className="bk-cal" aria-hidden="true"><b>{on({ month: 'short' })}</b><strong>{on({ day: 'numeric' })}</strong><span>{on({ weekday: 'short' })}</span></div>
              <div>
                <p className="pr-until">{!d.ended && <span className="bk-label">Book by</span>} {longDate(d.eventDate)}</p>
                {!d.ended && <Countdown details={{ eventDate: d.eventDate, eventTime: d.eventTime || '23:59' }} className="pr-countdown" />}
                {d.address && <p className="bk-where">{d.address}</p>}
              </div>
            </div>
          </div>
          <div className="bk-stub">
            <p className="bk-pick">{d.ended ? 'Bookings are closed' : 'Pick a service below'}</p>
            <CtaButton d={d} />
          </div>
        </div>
      </header>
      <OfferBanner hasPromoCode={!!d.hasPromoCode} promoPercent={d.promoPercent} saleCount={d.saleCount ?? 0} endsAt={d} orderingOpen={!d.ended} countdown={false} />
      <section id="shop" className="pr-shop" aria-label="Services">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

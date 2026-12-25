// Menu Drop: a café chalkboard in a wooden frame (business name hand-lettered, a "Fresh today" strip, a steaming bowl drawn in chalk)
// over a faint gingham tablecloth; products are a swipeable deck of flip cards drawn as little chalkboards with dotted price leaders (Menu Drop block of invitations.css).
import type { LayoutProps } from '.';
import { Countdown, Cover, heroAttrs, longDate, schemeVars } from '../parts';
import { coverFor, fontPair } from '../style-render';
import { CtaButton, PromoFooter, type PromoView } from '../../promo/PromoParts';
import OfferBanner from '../../promo/OfferBanner';

// The one hand-lettered font for this design, loaded only when a Menu Drop page renders.
const MD2_FONT = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap';

// Chalk doodles: a bowl of rice with rising steam between two herb sprigs (hidden when the business has a logo), and corner flourishes.
const Sprig = ({ flip }: { flip?: boolean }) => (
  <svg className="md2-sprig" viewBox="0 0 60 24" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M2 14c18-1 36-2 56-8M14 13c-2-6 2-10 6-11 0 5-2 9-6 11zM28 11c-1-6 3-9 7-10 0 5-3 8-7 10zM20 13c4 4 9 5 13 3-4-3-8-4-13-3zM36 10c4 4 9 4 12 2-3-3-7-4-12-2z" />
  </svg>
);
const Chalk = () => (
  <>
    <div className="md2-corners" aria-hidden="true"><i /><i /><i /><i /></div>
    <div className="md2-chalk" aria-hidden="true">
      <Sprig />
      <svg className="md2-bowl" viewBox="0 0 64 56">
        <g className="md2-steam"><path d="M22 20c-4-5 4-8 0-13" /><path d="M32 20c-4-5 4-8 0-14" /><path d="M42 20c-4-5 4-8 0-13" /></g>
        <path d="M6 30h52c0 12-11 20-26 20S6 42 6 30zM22 50l-2 4h24l-2-4M12 30c3-6 9-8 14-6 4-4 10-4 14 0 5-2 11 0 13 6" />
      </svg>
      <Sprig flip />
    </div>
  </>
);

export default function MenuDrop({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  const own = !!fontPair(style);
  return (
    <main className={`inv pr md2${own ? ' md2-own-font' : ''}`} style={schemeVars(scheme, style)}>
      {!own && <link rel="stylesheet" href={MD2_FONT} />}
      <header {...heroAttrs('pr-hero md2-board', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        {d.logo && <img className="pr-logo" src={d.logo} alt={`${d.businessName} logo`} />}
        <Chalk />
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

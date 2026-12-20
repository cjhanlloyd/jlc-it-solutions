// The offer strip under the promo hero. The business's code stays private: it only says a code exists.
import { Countdown } from '../invitations/parts';

type Props = { hasPromoCode: boolean; promoPercent?: number; saleCount: number; endsAt: { eventDate: string; eventTime?: string }; orderingOpen: boolean; countdown?: boolean };

export default function OfferBanner({ hasPromoCode, promoPercent, saleCount, endsAt, orderingOpen, countdown = true }: Props) {
  if (!orderingOpen || (!hasPromoCode && saleCount < 1)) return null;
  return (
    <aside className="pr-offer" aria-label="Current offer">
      {saleCount > 0 && <p className="pr-offer-line">{saleCount} {saleCount === 1 ? 'item' : 'items'} on sale</p>}
      {hasPromoCode && <p className="pr-offer-line">Have a promo code? Enter it at checkout{promoPercent ? ` for ${promoPercent}% off` : ''}</p>}
      {/* Same clock and no-end-time rule as the hero countdown; the hero passes countdown={false} so only one shows */}
      {countdown && <Countdown details={{ eventDate: endsAt.eventDate, eventTime: endsAt.eventTime || '23:59' }} className="pr-offer-cd" />}
    </aside>
  );
}

// Noel: Christmas greeting, a festive garland over a warm hero, rounded cards.
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

export default function Noel({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr nl" style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Season's greetings" deco={<div className="nl-garland" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

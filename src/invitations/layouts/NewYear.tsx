// NewYear: midnight hero with gold rules and sparkles, serif display type.
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

export default function NewYear({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr ny" style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Happy New Year" deco={<div className="ny-stars" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i></div>} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

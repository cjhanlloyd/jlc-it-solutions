// Launch: bold, left-aligned sans type with a heavy colour bar and square cards.
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

export default function Launch({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr ln" style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Now open" deco={<div className="ln-bar" aria-hidden="true" />} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

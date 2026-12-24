// Noel: Christmas greeting. A velvet hero in the scheme's primary with hanging ornaments, soft snow and a ribbon and bow;
// the countdown reads as gift tags and the product cards as ribboned gifts (all in the Noel block of invitations.css).
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

// [left %, string length px, ball size px, finish]: g gold, i ivory, f frosted glass, d drop-shaped gold.
const ORNAMENTS: [number, number, number, string][] = [
  [5, 26, 22, 'g'], [15, 54, 30, 'i'], [26, 18, 18, 'd'], [37, 40, 26, 'f'], [50, 66, 34, 'g'],
  [63, 30, 24, 'i'], [74, 50, 28, 'd'], [85, 22, 20, 'f'], [95, 44, 26, 'g'],
];
// [left %, delay s, duration s, size px, drift px]; negative delays so the snow is already falling on load.
const FLAKES: [number, number, number, number, number][] = [
  [3, -2, 11, 4, 18], [9, -7, 14, 3, -12], [16, -4, 12, 5, 22], [22, -10, 16, 3, -16], [29, -1, 13, 4, 14], [35, -8, 15, 6, -20],
  [42, -5, 12, 3, 16], [48, -12, 17, 4, -10], [55, -3, 14, 5, 20], [61, -9, 13, 3, -18], [67, -6, 16, 4, 12], [73, -11, 12, 6, -14],
  [79, -2, 15, 3, 18], [85, -7, 13, 5, -22], [90, -4, 17, 4, 10], [96, -10, 14, 3, -12], [12, -13, 18, 7, 8], [70, -14, 19, 7, -8],
];
const v = (o: Record<string, string>) => o as CSSProperties;

const Deco = () => (
  <>
    <div className="nl-snow" aria-hidden="true">
      {FLAKES.map(([x, delay, dur, size, drift]) => <i key={x} style={v({ '--x': `${x}%`, '--t': `${delay}s`, '--d': `${dur}s`, '--s': `${size}px`, '--w': `${drift}px` })} />)}
    </div>
    <div className="nl-ornaments" aria-hidden="true">
      {ORNAMENTS.map(([x, len, size, finish], n) => <i key={x} className={`nl-${finish}`} style={v({ '--x': `${x}%`, '--l': `${len}px`, '--s': `${size}px`, '--t': `${-n * 0.7}s` })} />)}
    </div>
  </>
);

export default function Noel({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className="inv pr nl" style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Season's greetings" deco={<Deco />} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

// NewYear: a countdown to midnight. A fixed midnight hero with a faint clock face at 11:59, fireworks bursting behind the headline
// and falling gold confetti; the countdown as a flip clock and the product cards as gold-framed party tickets (all in the NewYear block of invitations.css).
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

// [left %, top %, size px, delay s, duration s, colour]: g gold (the scheme accent lifted), i ivory, r rose gold.
const BURSTS: [number, number, number, number, number, string][] = [
  [12, 18, 150, -0.4, 4.2, 'g'], [86, 14, 180, -2.1, 4.8, 'i'], [50, 6, 110, -3.3, 5.2, 'r'], [10, 70, 120, -1.5, 4.5, 'i'], [90, 64, 140, -3.9, 5.6, 'g'],
];
// [left %, delay s, duration s, width px, drift px, gold?]; negative delays so confetti is already falling on load.
const CONFETTI: [number, number, number, number, number, boolean][] = [
  [4, -1, 9, 6, 20, true], [11, -6, 11, 4, -16, false], [19, -3, 10, 7, 14, true], [27, -8, 12, 5, -22, true], [34, -2, 9, 4, 18, false], [41, -5, 11, 6, -12, true],
  [48, -9, 13, 5, 16, true], [56, -4, 10, 7, -18, false], [63, -7, 12, 4, 22, true], [70, -1, 9, 6, -14, true], [77, -10, 13, 5, 12, false], [84, -3, 11, 7, -20, true],
  [91, -6, 10, 4, 16, true], [97, -8, 12, 6, -10, false],
];
const v = (o: Record<string, string>) => o as CSSProperties;

const Deco = () => (
  <>
    <div className="ny-sky" aria-hidden="true"><i className="ny-clock" /></div>
    <div className="ny-fireworks" aria-hidden="true">
      {BURSTS.map(([x, y, size, delay, dur, c]) => <i key={x} className={`ny-${c}`} style={v({ '--x': `${x}%`, '--y': `${y}%`, '--s': `${size}px`, '--t': `${delay}s`, '--d': `${dur}s` })} />)}
    </div>
    <div className="ny-confetti" aria-hidden="true">
      {CONFETTI.map(([x, delay, dur, w, drift, gold]) => <i key={x} className={gold ? undefined : 'ny-i'} style={v({ '--x': `${x}%`, '--t': `${delay}s`, '--d': `${dur}s`, '--w': `${w}px`, '--dx': `${drift}px` })} />)}
    </div>
  </>
);

export default function NewYear({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  // ny-over: ordering closed before the end date, so the flip clock must not suggest the sale is still on
  return (
    <main className={`inv pr ny${d.ended ? ' ny-over' : ''}`} style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Happy New Year" deco={<Deco />} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

// Launch: a grand opening. A striped shop awning over a bright sunburst hero; a satin ribbon across it that splits once on load,
// a burst of confetti from the cut and a "Now open" stamp landing in the gap; bold grotesk type and lifted cards (all in the Launch block of invitations.css).
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor, fontPair } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

// [x offset cqw, y offset px, rotation deg, colour, dot?, low?] from the cut; colours: p primary, a accent, y accent lifted.
// Low pieces land beside the text and show only on wide screens, so nothing crosses the headline on a phone.
const CONFETTI: [number, number, number, string, boolean, boolean][] = [
  [-44, -50, 20, 'a', false, false], [-34, 30, -35, 'p', true, false], [-26, -62, 60, 'y', false, false], [-18, 24, -15, 'a', true, false], [-14, -40, 80, 'p', false, false],
  [15, -46, -60, 'a', false, false], [20, 30, 30, 'y', true, false], [28, -64, -20, 'p', false, false], [36, 22, 45, 'a', false, false], [45, -36, -70, 'y', true, false],
  [-46, 160, 30, 'p', false, true], [-40, 300, -50, 'a', true, true], [-45, 430, 15, 'y', false, true], [-38, 540, -30, 'p', true, true],
  [40, 190, -25, 'a', false, true], [46, 330, 55, 'p', true, true], [39, 460, -40, 'y', false, true], [45, 580, 20, 'a', false, true],
];
const v = (o: Record<string, string>) => o as CSSProperties;

const Deco = () => (
  <>
    <div className="ln-awning" aria-hidden="true" />
    <div className="ln-confetti" aria-hidden="true">
      {CONFETTI.map(([x, y, r, c, dot, low], n) => (
        <i key={n} className={`ln-${c}${dot ? ' ln-dot' : ''}${low ? ' ln-low' : ''}`} style={v({ '--dx': `${x}`, '--dy': `${y}px`, '--r': `${r}deg`, '--t': `${0.75 + (n % 5) * 0.04}s` })} />
      ))}
    </div>
    <div className="ln-ribbon" aria-hidden="true"><i /><i /></div>
    <div className="ln-stamp" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs><path id="ln-ring" d="M100 100m-79 0a79 79 0 1 1 158 0a79 79 0 1 1-158 0" /></defs>
        <circle cx="100" cy="100" r="96" className="ln-stamp-disc" />
        <circle cx="100" cy="100" r="62" className="ln-stamp-line" />
        <text className="ln-stamp-ring"><textPath href="#ln-ring" textLength="490" lengthAdjust="spacing">BUKAS NA ★ NOW OPEN ★ BUKAS NA ★ NOW OPEN ★</textPath></text>
        <text x="100" y="98" className="ln-stamp-big">NOW</text>
        <text x="100" y="134" className="ln-stamp-big">OPEN</text>
      </svg>
    </div>
  </>
);

export default function Launch({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  return (
    <main className={`inv pr ln${fontPair(style) ? ' ln-own-font' : ''}`} style={schemeVars(scheme, style)}>
      <PromoHeader d={d} cover={cover} primary={scheme.primary} eyebrow="Grand opening" deco={<Deco />} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

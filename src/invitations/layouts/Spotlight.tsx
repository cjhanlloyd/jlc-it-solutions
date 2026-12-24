// Spotlight: a dark, calm stage (tinted by the scheme's primary) with a soft beam slowly sweeping across. The lit feature under the beam
// is the cover photo in an arched frame, or with no cover the logo, or the business initial; products as arched cards (all in the Spotlight block of invitations.css).
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { schemeVars } from '../parts';
import { coverFor } from '../style-render';
import { PromoFooter, PromoHeader, type PromoView } from '../../promo/PromoParts';

// [left %, delay s, duration s, size px]; dust drifting up through the light, negative delays so it is already moving on load.
const MOTES: [number, number, number, number][] = [[38, -2, 13, 3], [46, -9, 16, 2], [52, -5, 12, 4], [58, -12, 17, 2], [42, -7, 15, 2], [62, -3, 14, 3], [49, -14, 18, 2], [55, -10, 13, 3]];
const v = (o: Record<string, string>) => o as CSSProperties;

export default function Spotlight({ details: d, scheme, photos, style, rsvpSlot }: LayoutProps<PromoView>) {
  const { cover } = coverFor(style, photos);
  const initial = [...d.businessName.trim()][0]?.toUpperCase() ?? '';
  const deco = (
    <>
      <div className="sp-stage" aria-hidden="true"><i className="sp-beam" /><i className="sp-beam sp-beam2" /></div>
      <div className="sp-motes" aria-hidden="true">
        {MOTES.map(([x, delay, dur, size]) => <i key={x} style={v({ '--x': `${x}%`, '--t': `${delay}s`, '--d': `${dur}s`, '--s': `${size}px` })} />)}
      </div>
      {/* The featured piece: decorative, since the cover is decorative everywhere and the logo/name are read out by the header */}
      <div className={`sp-feature${cover ? ' sp-photo' : d.logo ? ' sp-mark' : ' sp-initial'}`} aria-hidden="true">
        {cover ? <span className="sp-frame"><img src={cover.url} alt="" decoding="async" style={{ objectPosition: `${cover.x}% ${cover.y}%`, transform: `scale(${cover.zoom})`, transformOrigin: `${cover.x}% ${cover.y}%` }} /></span>
          : d.logo ? <img src={d.logo} alt="" decoding="async" /> : <span>{initial}</span>}
      </div>
    </>
  );
  // The cover lives in the lit frame, not behind the text; with no cover the logo is the feature, so the header does not repeat it.
  return (
    <main className="inv pr sp" style={schemeVars(scheme, style)}>
      <PromoHeader d={cover ? d : { ...d, logo: undefined }} cover={null} primary={scheme.primary} eyebrow="Special offer" deco={deco} />
      <section id="shop" className="pr-shop" aria-label="Products">{rsvpSlot}</section>
      <PromoFooter d={d} />
    </main>
  );
}

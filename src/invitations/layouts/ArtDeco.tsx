// Art Deco: Gatsby-era glamour. The darker scheme colour is the ground (like Starlight), gold lines from the accent:
// a framed hero with corner fans and a sunburst, tall geometric caps, chevron rules between sections, stepped photo corners.
import { useState, type CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { displaySafe, isDark } from '../../../shared/invitation-style';
import { wedding, type InvitationDetails } from '../../../shared/occasions/wedding';
import { Cover, Countdown, fieldVars, MapLink, Photos, heroAttrs, longDate, schemeVars, time12, venues } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './artdeco.css';

const pt = (r: number, deg: number) => { const a = (deg * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 - r * Math.sin(a)).toFixed(1)}`; };
const RAYS = Array.from({ length: 11 }, (_, i) => (i + 1) * 15);

// A half sunburst standing on a double base line.
const Fan = () => (
  <svg className="dc-fan" viewBox="0 0 200 104" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1">
      {[90, 66, 42].map((r) => <path key={r} d={`M${100 - r} 100A${r} ${r} 0 0 1 ${100 + r} 100`} />)}
      {RAYS.map((a) => <path key={a} d={`M${pt(42, a)}L${pt(90, a)}`} />)}
      <path d="M0 100H200M24 103.5H176" />
    </g>
    <path d="M80 100A20 20 0 0 1 120 100Z" fill="currentColor" />
  </svg>
);

// Stepped lines either side of a diamond, with chevrons pointing in.
const Rule = () => (
  <svg className="dc-rule" viewBox="0 0 240 20" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1">
      <path d="M0 10H86M154 10H240M36 6H86M154 6H204M36 14H86M154 14H204" />
      <path d="M92 4l6 6-6 6M100 4l6 6-6 6M148 4l-6 6 6 6M140 4l-6 6 6 6" />
      <path d="M120 2l8 8-8 8-8-8z" />
    </g>
    <path d="M120 6l4 4-4 4-4-4z" fill="currentColor" />
  </svg>
);

// A quarter fan with two stepped brackets; CSS turns it for each corner.
const Corner = ({ at }: { at: string }) => (
  <svg className={`dc-corner dc-${at}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1">
      <path d="M2 46V14H14V2H46M8 46V20H20V8H46" />
      <path d="M2 26A24 24 0 0 0 26 2M2 9L9 2" />
    </g>
    <path d="M2 2H14A12 12 0 0 1 2 14Z" fill="currentColor" />
  </svg>
);

export default function ArtDeco({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<InvitationDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  const places = venues(d);
  // A dark scheme keeps its ground; a light one is turned to ink, so the gold always sits on a deep colour.
  const [ink, paper] = isDark(scheme.background, scheme.text) ? [scheme.background, scheme.text] : [scheme.text, scheme.background];
  const night = {
    '--bg': ink, '--fg': paper, '--pd': displaySafe(scheme.primary, ink), '--gold': displaySafe(scheme.accent, ink), '--gold-t': displaySafe(scheme.accent, ink, 4.5),
    ...fieldVars(ink, paper),
  } as CSSProperties;
  const rule = <Rule />;
  const [taps, setTaps] = useState(0);
  return (
    <main className="inv dc" style={{ ...schemeVars(scheme, style), ...night }}>
      <header {...heroAttrs('dc-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        <Corner at="tl" /><Corner at="tr" /><Corner at="bl" /><Corner at="br" />
        <i className="dc-shine" aria-hidden="true" />
        <button type="button" className="dc-burst" aria-label="Light up the sunburst" onClick={() => setTaps((n) => n + 1)}>
          <span key={taps} className={taps ? 'dc-pulse' : 'dc-rise'}><Fan /></span>
          {taps > 0 && (
            <span key={`s${taps}`} className="dc-sparks" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--x': `${Math.round(-Math.cos((i * Math.PI) / 9) * 120)}px`, '--y': `${Math.round(-Math.sin((i * Math.PI) / 9) * 90)}px` } as CSSProperties} />)}
            </span>
          )}
        </button>
        <p className="dc-kicker">Together with their families</p>
        <div className="dc-marquee">
          <i className="dc-rays" aria-hidden="true" />
          <h1 className="dc-names">
            <span>{d.partner1}</span> <span className="dc-amp"><span>&amp;</span></span> <span>{d.partner2}</span>
          </h1>
        </div>
        <p className="dc-invite">request the pleasure of your company at the celebration of their marriage</p>
        <p className="dc-date"><span>{longDate(d.eventDate)}</span>{d.eventTime && <span>{time12(d.eventTime)}</span>}</p>
        <Countdown details={d} className="dc-countdown" />
      </header>

      <div className="dc-body">
        {d.message && <>{rule}<p className="dc-message">{d.message}</p></>}

        {places.length > 0 && (
          <section className="dc-sec" aria-labelledby="dc-where">
            {rule}
            <h2 id="dc-where">Where</h2>
            <div className="dc-venues">
              {places.map(([label, v]) => (
                <div key={label} className="dc-card">
                  <p className="dc-kicker">{label}</p>
                  <h3>{v.name}</h3>
                  {v.address && <p>{v.address}</p>}
                  <MapLink venue={v} />
                </div>
              ))}
            </div>
          </section>
        )}

        {d.schedule.length > 0 && (
          <section className="dc-sec" aria-labelledby="dc-program">
            {rule}
            <h2 id="dc-program">The evening</h2>
            <ol className="dc-schedule">
              {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="dc-attire" className="dc-sec" kicker="dc-kicker" before={rule} />

        <MoreSections details={d} events={events} id="dc-more" className="dc-sec" kicker="dc-kicker" before={rule} />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="dc-gifts" className="dc-sec" kicker="dc-kicker" before={rule} />

        {photos.length > 0 && (
          <section className="dc-sec" aria-labelledby="dc-gallery">
            {rule}
            <h2 id="dc-gallery">Moments</h2>
            <Photos photos={photos} title={wedding.title(d)} className="dc-photos" layout={events?.galleryLayout} />
          </section>
        )}
        <GuestGallery events={events} kicker="dc-kicker" className="dc-sec" />

        {rsvpSlot && (
          <section className="dc-sec" aria-labelledby="dc-rsvp">
            {rule}
            <h2 id="dc-rsvp">Kindly reply</h2>
            {d.rsvpDeadline && <p className="dc-kicker">By {longDate(d.rsvpDeadline)}</p>}
            {rsvpSlot}
          </section>
        )}
      </div>
    </main>
  );
}

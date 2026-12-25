// Filipiniana: Philippine heritage elegance. Calado lace bands, an arched hero crowned by terno butterfly sleeves,
// capiz-window panels (a faint lattice with a pearly sheen), sampaguita dividers, a graceful serif with italic accents.
import { useState, type CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { isDark } from '../../../shared/invitation-style';
import { wedding, type InvitationDetails } from '../../../shared/occasions/wedding';
import { Cover, Countdown, displayVars, MapLink, Photos, heroAttrs, longDate, schemeVars, time12, venues } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './filipiniana.css';

// The left butterfly sleeve and half the neckline, with two pleats; drawn again mirrored for the right.
const SLEEVE = 'M18 88C12 56 24 26 62 12C70 32 86 48 104 54Q114 60 120 60M30 52Q62 44 94 56M44 28Q68 34 98 55';
const BODICE = 'M18 88C12 56 24 26 62 12C70 32 86 48 104 54Q114 60 120 60V88Z';
const Terno = () => (
  <svg className="fp-terno" viewBox="0 0 240 92" aria-hidden="true" focusable="false">
    <g fill="currentColor" fillOpacity=".14">
      <path d={BODICE} />
      <path d={BODICE} transform="matrix(-1 0 0 1 240 0)" />
    </g>
    <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <path d={SLEEVE} />
      <path d={SLEEVE} transform="matrix(-1 0 0 1 240 0)" />
    </g>
    <circle cx="120" cy="72" r="2.4" fill="currentColor" />
  </svg>
);

// Sampaguita: five petals round a centre, between two fine lines.
const Bloom = () => (
  <svg className="fp-bloom" viewBox="0 0 200 24" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1">
      <path d="M8 12H80M120 12H192" />
      {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="100" cy="6.6" rx="3" ry="5.2" transform={`rotate(${a} 100 12)`} />)}
    </g>
    <circle cx="100" cy="12" r="1.8" fill="currentColor" />
    <circle cx="86" cy="12" r="1.3" fill="currentColor" />
    <circle cx="114" cy="12" r="1.3" fill="currentColor" />
  </svg>
);

// [left %, delay s, drift px] for the blossoms a tap lets fall.
const FALL = [[6, 0, 14], [15, .35, -10], [24, .1, 8], [33, .5, -16], [42, .2, 12], [51, .45, -8], [60, .05, 16], [69, .55, -12], [78, .25, 10], [87, .4, -14]];
// Nothing until the first tap; each tap re-mounts the blossoms (key) so they fall again.
export const Blossoms = ({ taps }: { taps: number }) => taps ? (
  <div className="fp-shower" key={taps} aria-hidden="true">
    {FALL.map(([x, delay, drift]) => <i key={x} style={{ left: `${x}%`, animationDelay: `${delay}s`, '--w': `${drift}px` } as CSSProperties} />)}
  </div>
) : null;

export default function Filipiniana({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<InvitationDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  const places = venues(d);
  // The capiz sheen only lightens a light ground, so text on a dark scheme keeps its contrast.
  const sheen = { '--sheen': isDark(scheme.background, scheme.text) ? 'transparent' : 'rgba(255,255,255,.6)' } as CSSProperties;
  const bloom = <Bloom />;
  const [taps, setTaps] = useState(0);
  return (
    <main className="inv fp" style={{ ...schemeVars(scheme, style), ...displayVars(scheme), ...sheen }}>
      <div className="fp-lace" aria-hidden="true" />
      <header {...heroAttrs('fp-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        <Terno />
        <p className="fp-kicker">Together with their families</p>
        <h1 className="fp-names"><span>{d.partner1}</span> <span className="fp-amp">&amp;</span> <span>{d.partner2}</span></h1>
        <p className="fp-italic">invite you to share in the joy of their wedding</p>
        <button type="button" className="fp-tap" aria-label="Scatter sampaguita blossoms" onClick={() => setTaps(taps + 1)}>{bloom}</button>
        <p className="fp-date">{longDate(d.eventDate)}</p>
        {d.eventTime && <p className="fp-italic">at {time12(d.eventTime)}</p>}
        <Countdown details={d} className="fp-countdown" />
        <Blossoms taps={taps} />
      </header>

      <div className="fp-body">
        {d.message && <p className="fp-message">{d.message}</p>}

        {places.length > 0 && (
          <section className="fp-panel" aria-labelledby="fp-where">
            <h2 id="fp-where">Where</h2>
            {places.map(([label, v], i) => (
              <div key={label} className="fp-venue">
                {i > 0 && bloom}
                <p className="fp-kicker">{label}</p>
                <h3>{v.name}</h3>
                {v.address && <p>{v.address}</p>}
                <MapLink venue={v} />
              </div>
            ))}
          </section>
        )}

        {d.schedule.length > 0 && (
          <section className="fp-panel" aria-labelledby="fp-program">
            <h2 id="fp-program">Programme</h2>
            <ol className="fp-schedule">
              {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="fp-attire" className="fp-panel" kicker="fp-kicker" />

        <MoreSections details={d} events={events} id="fp-more" className="fp-panel" kicker="fp-kicker" />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="fp-gifts" className="fp-panel" kicker="fp-kicker" />

        {photos.length > 0 && (
          <section className="fp-sec" aria-labelledby="fp-gallery">
            {bloom}
            <h2 id="fp-gallery">Our story</h2>
            <Photos photos={photos} title={wedding.title(d)} className="fp-photos" layout={events?.galleryLayout} />
          </section>
        )}
        <GuestGallery events={events} kicker="fp-kicker" className="fp-sec" />

        {rsvpSlot && (
          <section className="fp-panel" aria-labelledby="fp-rsvp">
            <h2 id="fp-rsvp">Kindly reply</h2>
            {d.rsvpDeadline && <p className="fp-italic">by {longDate(d.rsvpDeadline)}</p>}
            {rsvpSlot}
          </section>
        )}
      </div>
      <div className="fp-lace fp-lace-end" aria-hidden="true" />
    </main>
  );
}

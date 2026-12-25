// Monogram: a refined classic crest. The couple's initials inside a laurel wreath, a cream sheet on a deeper ground,
// ink type with one accent, letterpress double rules, small caps and generous space.
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { wedding, type InvitationDetails } from '../../../shared/occasions/wedding';
import { Cover, Countdown, displayVars, MapLink, Photos, heroAttrs, longDate, schemeVars, time12, venues } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './monogram.css';

const initial = (s: string) => (Array.from(s.trim())[0] ?? '').toUpperCase();

// One laurel branch up the left of a circle (y down: 90 deg is the bottom, 180 the left); a pair of leaves at each node.
const R = 82;
const at = (deg: number, r = R) => { const a = (deg * Math.PI) / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
const f = (n: number) => n.toFixed(1);
const LEAF = 'M0 0C4.5-5 4.5-11 0-17C-4.5-11-4.5-5 0 0Z';
const NODES = Array.from({ length: 11 }, (_, i) => 106 + i * 13);
const [sx, sy] = at(100), [ex, ey] = at(246);
const Branch = () => (
  <>
    <path className="mg-draw" pathLength="1" d={`M${f(sx)} ${f(sy)}A${R} ${R} 0 0 1 ${f(ex)} ${f(ey)}`} fill="none" stroke="currentColor" strokeWidth="1.2" />
    {NODES.flatMap((deg, i) => {
      const [x, y] = at(deg);
      return [-32, 32].map((o) => <path key={`${deg}${o}`} className="mg-leaf" style={{ '--i': i } as CSSProperties} d={LEAF} transform={`translate(${f(x)} ${f(y)}) rotate(${deg + 180 + o})`} />);
    })}
    <path d={LEAF} transform={`translate(${f(ex)} ${f(ey)}) rotate(${246 + 180})`} />
  </>
);
const Laurel = () => (
  <svg className="mg-laurel" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <g fill="currentColor">
      <Branch />
      <g transform="matrix(-1 0 0 1 200 0)"><Branch /></g>
    </g>
    <g fill="none" stroke="currentColor" strokeWidth=".8">
      <circle className="mg-draw" pathLength="1" cx="100" cy="100" r="60" />
      <circle className="mg-draw" pathLength="1" cx="100" cy="100" r="56" />
      <path d="M100 182c-9-7-18-4-16 2s10 3 16-2c6 5 14 8 16 2s-7-9-16-2M100 182l-9 13M100 182l9 13" />
    </g>
    <path d="M100 8l4 5-4 5-4-5z" fill="currentColor" />
  </svg>
);

export default function Monogram({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<InvitationDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  const places = venues(d);
  return (
    <main className="inv mg" style={{ ...schemeVars(scheme, style), ...displayVars(scheme) }}>
      <div className="mg-sheet">
        <div className="mg-sparks" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
        <header {...heroAttrs('mg-hero', cover, scheme.primary)}>
          {cover && <Cover {...cover} />}
          <div className="mg-crest" aria-hidden="true">
            <Laurel />
            <span className="mg-ring" />
            <p className="mg-mono"><span>{initial(d.partner1)}</span><span className="mg-mono-amp">&amp;</span><span>{initial(d.partner2)}</span></p>
          </div>
          <p className="mg-kicker">Together with their families</p>
          <h1 className="mg-names"><span>{d.partner1}</span> <span className="mg-amp">&amp;</span> <span>{d.partner2}</span></h1>
          <p className="mg-italic">request the pleasure of your company at their marriage</p>
          <p className="mg-dateline"><span>{longDate(d.eventDate)}</span>{d.eventTime && <span>{time12(d.eventTime)}</span>}</p>
          <Countdown details={d} className="mg-countdown" />
        </header>

        {d.message && <p className="mg-sec mg-message">{d.message}</p>}

        {places.length > 0 && (
          <section className="mg-sec" aria-labelledby="mg-where">
            <h2 id="mg-where">Where</h2>
            <div className="mg-venues">
              {places.map(([label, v]) => (
                <div key={label}>
                  <p className="mg-kicker">{label}</p>
                  <h3>{v.name}</h3>
                  {v.address && <p>{v.address}</p>}
                  <MapLink venue={v} />
                </div>
              ))}
            </div>
          </section>
        )}

        {d.schedule.length > 0 && (
          <section className="mg-sec" aria-labelledby="mg-program">
            <h2 id="mg-program">Order of the day</h2>
            <ol className="mg-schedule">
              {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="mg-attire" className="mg-sec" kicker="mg-kicker" />

        <MoreSections details={d} events={events} id="mg-more" className="mg-sec" kicker="mg-kicker" />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="mg-gifts" className="mg-sec" kicker="mg-kicker" />

        {photos.length > 0 && (
          <section className="mg-sec" aria-labelledby="mg-gallery">
            <h2 id="mg-gallery">Portraits</h2>
            <Photos photos={photos} title={wedding.title(d)} className="mg-photos" layout={events?.galleryLayout} />
          </section>
        )}
        <GuestGallery events={events} kicker="mg-kicker" className="mg-sec" />

        {rsvpSlot && (
          <section className="mg-sec" aria-labelledby="mg-rsvp">
            <h2 id="mg-rsvp">Kindly reply</h2>
            {d.rsvpDeadline && <p className="mg-italic">by {longDate(d.rsvpDeadline)}</p>}
            {rsvpSlot}
          </section>
        )}
      </div>
    </main>
  );
}

// Portrait: a full-bleed, photo-led card for any occasion. The front text comes from the occasion's card();
// with a cover photo the hero is a tall photo with the text at the bottom, without one it is a framed typographic hero.
import { useState, type CSSProperties } from 'react';
import type { LayoutProps } from '.';
import type { Venue } from '../../../shared/invitation-fields';
import { occasionForDetails } from '../../../shared/occasions';
import { Cover, Countdown, displayVars, MapLink, Photos, heroAttrs, longDate, schemeVars, time12, venues } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './portrait.css';

// [left %, top %, size px, duration s]
const BOKEH = [[8, 18, 46, 9], [22, 62, 22, 7], [34, 8, 16, 8], [52, 44, 34, 11], [68, 14, 26, 7.5], [84, 34, 52, 10], [90, 70, 18, 8.5], [12, 82, 30, 12], [70, 80, 40, 9.5]];

export default function Portrait({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps) {
  const { cover, gallery: photos } = coverFor(style, all);
  const occasion = occasionForDetails(d);
  const c = occasion.card(d);
  // Weddings label their ceremony and reception; the other occasions have one venue.
  const places: [string, Venue][] = 'ceremony' in d ? venues(d) : d.venue?.name ? [['', d.venue]] : [];
  const [taps, setTaps] = useState(0);
  const countdown = c.dateLine ? <Countdown details={d} className="pt-countdown" /> : null;
  return (
    <main className="inv pt" style={{ ...schemeVars(scheme, style), ...displayVars(scheme) }}>
      <header {...heroAttrs('pt-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        {cover && <span className="pt-vignette" aria-hidden="true" />}
        <div className="pt-bokeh" aria-hidden="true">
          {BOKEH.map(([x, y, size, t], n) => <i key={n} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDuration: `${t}s`, animationDelay: `${-n * 1.3}s` }} />)}
        </div>
        <div className="pt-front">
          {c.kicker && <p className="pt-kicker">{c.kicker}</p>}
          <div className="pt-tap">
            <h1 className="pt-headline">{c.headline}</h1>
            <button type="button" className="pt-love" aria-label="Send hearts" onClick={() => setTaps((n) => n + 1)} />
            {taps > 0 && (
              <span key={taps} className="pt-hearts" aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--x': `${(i - 3.5) * 26}px`, '--y': `${-60 - (i % 3) * 30}px` } as CSSProperties}>♥</i>)}
              </span>
            )}
          </div>
          {c.subline && <p className="pt-subline">{c.subline}</p>}
          {cover && countdown}
        </div>
      </header>

      <div className="pt-wrap">
        {c.dateLine && (
          <section aria-labelledby="pt-when">
            <h2 id="pt-when">When</h2>
            <p className="pt-date">{c.dateLine}</p>
            {!cover && countdown}
          </section>
        )}

        {d.message && <p className="pt-message">{d.message}</p>}

        {places.length > 0 && (
          <section aria-labelledby="pt-where">
            <h2 id="pt-where">Where</h2>
            {places.map(([label, v]) => (
              <div key={label} className="pt-venue">
                {label && <p className="pt-kicker">{label}</p>}
                <h3>{v.name}</h3>
                {v.address && <p>{v.address}</p>}
                <MapLink venue={v} />
              </div>
            ))}
          </section>
        )}

        {d.schedule?.length > 0 && (
          <section aria-labelledby="pt-program">
            <h2 id="pt-program">Program</h2>
            <ol className="pt-schedule">
              {d.schedule.map((s: { time: string; label: string }, i: number) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="pt-attire" kicker="pt-kicker" />

        <MoreSections details={d} events={events} id="pt-more" kicker="pt-kicker" />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="pt-gifts" kicker="pt-kicker" />

        <Photos photos={photos} title={occasion.title(d)} className="pt-photos" layout={events?.galleryLayout} />
        <GuestGallery events={events} kicker="pt-kicker" />

        {d.hostedBy && (
          <section aria-labelledby="pt-host">
            <h2 id="pt-host">Hosted by</h2>
            <p>{d.hostedBy}</p>
          </section>
        )}

        {rsvpSlot && (
          <section aria-labelledby="pt-rsvp">
            <h2 id="pt-rsvp">Kindly reply{d.rsvpDeadline && ` by ${longDate(d.rsvpDeadline)}`}</h2>
            {rsvpSlot}
          </section>
        )}
      </div>
    </main>
  );
}

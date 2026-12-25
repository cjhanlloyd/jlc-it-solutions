// Golden: an elegant milestone look, dark scheme background, gold accent rules, serif type, centred, big age.
import { useState } from 'react';
import type { LayoutProps } from '.';
import { birthday, ordinal, type BirthdayDetails } from '../../../shared/occasions/birthday';
import { Cover, Countdown, MapLink, Ordinal, Photos, longDate, schemeVars, time12, heroAttrs } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import TapBurst from './TapBurst';
import './golden.css';

// The big age (a star when there is none) that fills with gold, and throws champagne sparks when tapped.
function Mark({ age }: { age?: number }) {
  const [taps, setTaps] = useState(0);
  const mark = age ? <Ordinal n={age} /> : '★';
  return (
    <span className="gl-mark">
      <button type="button" className="gl-tap" aria-label={`Champagne sparkles${age ? ` for the ${ordinal(age)}` : ''}`} onClick={() => setTaps((n) => n + 1)}>
        <span className="gl-age" aria-hidden="true">{mark}</span>
        <span className="gl-fill" aria-hidden="true"><span className="gl-age">{mark}</span></span>
        <span className="gl-glint" aria-hidden="true"><span className="gl-age">{mark}</span></span>
        <TapBurst n={taps} />
      </button>
    </span>
  );
}

export default function Golden({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<BirthdayDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  return (
    <main className="inv gl" style={schemeVars(scheme, style)}>
      <div className="gl-wrap">
        <header {...heroAttrs('gl-hero', cover, scheme.primary)}>
          {cover && <Cover {...cover} />}
          <p className="gl-kicker">You're invited to</p>
          {/* The label keeps the sparkle button's wording out of the heading */}
          <h1 className="gl-title" aria-label={`${d.celebrant}'s ${d.age ? `${ordinal(d.age)} ` : ''}Birthday`}>
            <span className="gl-name">{d.celebrant}'s</span>{' '}
            <Mark age={d.age} />{' '}
            <span className="gl-kicker">Birthday</span>
          </h1>
          {d.headline && <p className="gl-italic">{d.headline}</p>}
          <p className="gl-date">{longDate(d.eventDate)}{d.eventTime && ` · ${time12(d.eventTime)}`}</p>
          <Countdown details={d} className="gl-countdown" />
        </header>

        {d.message && <p className="gl-italic gl-message">{d.message}</p>}

        <section aria-labelledby="gl-where">
          <h2 id="gl-where">Where</h2>
          <h3 className="gl-venue">{d.venue.name}</h3>
          {d.venue.address && <p>{d.venue.address}</p>}
          <MapLink venue={d.venue} />
        </section>

        {d.schedule.length > 0 && (
          <section aria-labelledby="gl-program">
            <h2 id="gl-program">Program</h2>
            <ol className="gl-schedule">
              {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="gl-attire" kicker="gl-kicker" />

        <MoreSections details={d} events={events} id="gl-more" kicker="gl-kicker" />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="gl-gifts" kicker="gl-kicker" />

        <Photos photos={photos} title={birthday.title(d)} className="gl-photos" layout={events?.galleryLayout} />
        <GuestGallery events={events} kicker="gl-kicker" />

        {d.hostedBy && (
          <section aria-labelledby="gl-host">
            <h2 id="gl-host">Hosted by</h2>
            <p className="gl-italic">{d.hostedBy}</p>
          </section>
        )}

        {rsvpSlot && (
          <section aria-labelledby="gl-rsvp">
            <h2 id="gl-rsvp">Kindly reply{d.rsvpDeadline && ` by ${longDate(d.rsvpDeadline)}`}</h2>
            {rsvpSlot}
          </section>
        )}
      </div>
    </main>
  );
}

// Pastel: a soft, playful birthday. A gentle scheme gradient with CSS blobs behind rounded cards and a big friendly age.
// All text sits on the scheme background inside the cards, so it keeps the scheme's contrast.
// Motion (pastel.css): balloons float up behind the name (tap one to pop it), the age bubbles in, bubbles drift behind the cards.
import { useEffect, useRef, useState } from 'react';
import type { LayoutProps } from '.';
import { birthday, type BirthdayDetails } from '../../../shared/occasions/birthday';
import { Cover, Countdown, displayVars, MapLink, Ordinal, Photos, heroAttrs, longDate, schemeVars, time12 } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './pastel.css';

const BACK_MS = 2600; // a popped balloon floats back after this

function Balloons() {
  const [popped, setPopped] = useState<number[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const pop = (i: number) => {
    if (popped.includes(i)) return;
    setPopped((p) => [...p, i]);
    timers.current.push(setTimeout(() => setPopped((p) => p.filter((x) => x !== i)), BACK_MS));
  };
  return (
    <div className="ps-balloons">
      {[0, 1, 2, 3].map((i) => (
        <button key={i} type="button" className={`ps-balloon${popped.includes(i) ? ' is-popped' : ''}`} aria-label={`Pop balloon ${i + 1}`} onClick={() => pop(i)}>
          <span className="ps-balloon-body" aria-hidden="true" />
          {popped.includes(i) && <span className="ps-burst" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} />)}</span>}
        </button>
      ))}
    </div>
  );
}

export default function Pastel({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<BirthdayDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  return (
    <main className="inv ps" style={{ ...schemeVars(scheme, style), ...displayVars(scheme) }}>
      <div className="ps-float" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
      <header {...heroAttrs('ps-hero', cover, scheme.primary)}>
        {cover && <Cover {...cover} />}
        <Balloons />
        <p className="ps-kicker">{d.headline || "You're invited"}</p>
        {d.age && <p className="ps-age"><span><Ordinal n={d.age} /></span></p>}
        <h1 className="ps-name">{d.celebrant}</h1>
        <p className="ps-sub">{d.age ? 'birthday party' : 'birthday celebration'}</p>
        {d.theme && <p className="ps-pill">Theme: {d.theme}</p>}
      </header>

      <section className="ps-card" aria-label="When">
        <p className="ps-date">{longDate(d.eventDate)}{d.eventTime && ` · ${time12(d.eventTime)}`}</p>
        <Countdown details={d} className="ps-countdown" />
      </section>

      {d.message && <p className="ps-card ps-message">{d.message}</p>}

      <section className="ps-card" aria-labelledby="ps-where">
        <h2 id="ps-where">Where</h2>
        <h3 className="ps-venue">{d.venue.name}</h3>
        {d.venue.address && <p>{d.venue.address}</p>}
        <MapLink venue={d.venue} />
      </section>

      {d.schedule.length > 0 && (
        <section className="ps-card" aria-labelledby="ps-program">
          <h2 id="ps-program">Party program</h2>
          <ol className="ps-schedule">
            {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
          </ol>
        </section>
      )}

      <AttireSection events={events} dressCode={d.dressCode} id="ps-attire" className="ps-card" kicker="ps-small" />

      <MoreSections details={d} events={events} id="ps-more" className="ps-card" kicker="ps-small" />
      <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="ps-gifts" className="ps-card" kicker="ps-small" />

      <Photos photos={photos} title={birthday.title(d)} className="ps-photos" layout={events?.galleryLayout} />
      <GuestGallery events={events} kicker="ps-small" className="ps-card" />

      {d.hostedBy && (
        <section className="ps-card" aria-labelledby="ps-host">
          <h2 id="ps-host">Hosted by</h2>
          <p>{d.hostedBy}</p>
        </section>
      )}

      {rsvpSlot && (
        <section className="ps-card" aria-labelledby="ps-rsvp">
          <h2 id="ps-rsvp">Kindly reply{d.rsvpDeadline && ` by ${longDate(d.rsvpDeadline)}`}</h2>
          {rsvpSlot}
        </section>
      )}
    </main>
  );
}

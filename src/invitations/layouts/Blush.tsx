// Blush: an elegant debut look, soft scheme background, italic serif name under a big "18", named tradition lists.
import type { CSSProperties } from 'react';
import type { LayoutProps } from '.';
import { TRADITIONS, debut, type DebutDetails } from '../../../shared/occasions/debut';
import { Cover, Countdown, MapLink, Photos, longDate, schemeVars, time12, heroAttrs } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import './blush.css';

const at = (i: number) => ({ '--i': i }) as CSSProperties;
// The opening's eight-petal rose again, small: it blooms either side of the "18".
const Rose = () => <span className="bl-rose" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={at(i)} />)}</span>;
// Two ribbon tails and a bow tied under the name.
const Ribbon = () => (
  <svg className="bl-ribbon" viewBox="0 0 240 32" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      <path d="M112 14C84 30 52 2 8 16M128 14c28 16 60-12 104 2" />
      <path d="M120 14C104 0 96 8 100 15s14 4 20-1c6 5 16 8 20 1s-4-15-20-1zM119 17l-9 13M121 17l9 13" />
    </g>
    <circle cx="120" cy="14" r="3" fill="currentColor" />
  </svg>
);

export default function Blush({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<DebutDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  const traditions = TRADITIONS.filter((t) => d[t.key]?.length);
  return (
    <main className="inv bl" style={schemeVars(scheme, style)}>
      <div className="bl-wrap">
        <header {...heroAttrs('bl-hero', cover, scheme.primary)}>
          {cover && <Cover {...cover} />}
          <p className="bl-kicker">{d.headline || 'Please join us to celebrate the debut of'}</p>
          <div className="bl-crown" aria-hidden="true"><Rose /><div className="bl-age">18</div><Rose /></div>
          <h1 className="bl-name">{d.debutante}</h1>
          <Ribbon />
          {d.theme && <p className="bl-kicker">{d.theme}</p>}
          <p className="bl-date">{longDate(d.eventDate)}{d.eventTime && ` · ${time12(d.eventTime)}`}</p>
          <Countdown details={d} className="bl-countdown" />
        </header>

        {d.message && <p className="bl-message">{d.message}</p>}

        <section aria-labelledby="bl-where">
          <h2 id="bl-where">Where</h2>
          <h3 className="bl-venue">{d.venue.name}</h3>
          {d.venue.address && <p>{d.venue.address}</p>}
          <MapLink venue={d.venue} />
        </section>

        {d.schedule.length > 0 && (
          <section aria-labelledby="bl-program">
            <h2 id="bl-program">Program</h2>
            <ol className="bl-schedule">
              {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
            </ol>
          </section>
        )}

        {(d.escort || traditions.length > 0) && (
          <section aria-labelledby="bl-court">
            <h2 id="bl-court">The court</h2>
            {d.escort && <><h3 className="bl-kicker">Escort</h3><p className="bl-escort">{d.escort}</p></>}
            {traditions.map((t) => (
              <div key={t.key} className="bl-list">
                <h3 className="bl-kicker">{t.label}</h3>
                <ol>{d[t.key]!.map((n, i) => <li key={i} style={at(i)}>{n}</li>)}</ol>
              </div>
            ))}
          </section>
        )}

        <AttireSection events={events} dressCode={d.dressCode} id="bl-attire" kicker="bl-kicker" />

        <MoreSections details={d} events={events} id="bl-more" kicker="bl-kicker" />
        <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="bl-gifts" kicker="bl-kicker" />

        <Photos photos={photos} title={debut.title(d)} className="bl-photos" layout={events?.galleryLayout} />
        <GuestGallery events={events} kicker="bl-kicker" />

        {d.hostedBy && (
          <section aria-labelledby="bl-host">
            <h2 id="bl-host">Hosted by</h2>
            <p className="bl-italic">{d.hostedBy}</p>
          </section>
        )}

        {rsvpSlot && (
          <section aria-labelledby="bl-rsvp">
            <h2 id="bl-rsvp">Kindly reply{d.rsvpDeadline && ` by ${longDate(d.rsvpDeadline)}`}</h2>
            {rsvpSlot}
          </section>
        )}
      </div>
    </main>
  );
}

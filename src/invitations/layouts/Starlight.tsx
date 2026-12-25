// Starlight: an evening debut. The darker of the scheme's background and text is the sky, the lighter its type,
// with a CSS star field, a glowing serif name, an elegant "18" and gold accents from the scheme accent.
import type { LayoutProps } from '.';
import { useState, type CSSProperties } from 'react';
import { displaySafe, isDark } from '../../../shared/invitation-style';
import { TRADITIONS, debut, type DebutDetails } from '../../../shared/occasions/debut';
import { Cover, Countdown, fieldVars, MapLink, Photos, heroAttrs, longDate, schemeVars, time12 } from '../parts';
import { coverFor } from '../style-render';
import { MoreSections } from '../more-sections';
import { AttireSection, GiftsSection, GuestGallery } from '../event-parts';
import TapBurst from './TapBurst';
import './starlight.css';

// The constellation round the 18, [x %, y %]; the ones in TAPS are stars a guest can tap.
const POINTS = [[3, 66], [9, 22], [28, 5], [50, 1], [73, 8], [93, 28], [97, 72], [80, 97], [20, 95]];
const TAPS = [1, 5, 8];
const at = (i: number) => ({ left: `${POINTS[i][0]}%`, top: `${POINTS[i][1]}%`, '--i': i }) as CSSProperties;

function Crown() {
  const [taps, setTaps] = useState<Record<number, number>>({});
  return (
    <div className="st-crown">
      <svg className="st-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {POINTS.slice(1).map(([x, y], i) => <line key={i} x1={POINTS[i][0]} y1={POINTS[i][1]} x2={x} y2={y} style={{ '--i': i } as CSSProperties} />)}
      </svg>
      <div className="st-age" aria-hidden="true">18</div>
      {POINTS.map((_, i) => TAPS.includes(i) ? (
        <button key={i} type="button" className="st-star" style={at(i)} aria-label={`Sparkle star ${TAPS.indexOf(i) + 1}`} onClick={() => setTaps((t) => ({ ...t, [i]: (t[i] ?? 0) + 1 }))}>
          <b aria-hidden="true">✦</b><TapBurst n={taps[i] ?? 0} />
        </button>
      ) : <span key={i} className="st-dot" style={at(i)} aria-hidden="true" />)}
    </div>
  );
}

export default function Starlight({ details: d, scheme, photos: all, style, rsvpSlot, giftQr, events }: LayoutProps<DebutDetails>) {
  const { cover, gallery: photos } = coverFor(style, all);
  const traditions = TRADITIONS.filter((t) => d[t.key]?.length);
  // A dark scheme keeps its sky; a light one is turned to night.
  const [sky, ink] = isDark(scheme.background, scheme.text) ? [scheme.background, scheme.text] : [scheme.text, scheme.background];
  const night = {
    '--ink': sky, '--paper': ink, '--pd-sky': displaySafe(scheme.primary, sky), '--ad-sky': displaySafe(scheme.accent, sky), ...fieldVars(sky, ink),
  } as CSSProperties;
  return (
    <main className="inv st" style={{ ...schemeVars(scheme, style), ...night }}>
      <div className="st-sky">
        <header {...heroAttrs('st-hero', cover, scheme.primary)}>
          {cover && <Cover {...cover} />}
          <span className="st-stars" aria-hidden="true" />
          <span className="st-shoot" aria-hidden="true" />
          <p className="st-kicker">{d.headline || 'Please join us to celebrate the debut of'}</p>
          <Crown />
          <h1 className="st-name">{d.debutante}</h1>
          {d.theme && <p className="st-kicker">{d.theme}</p>}
          <p className="st-date">{longDate(d.eventDate)}{d.eventTime && ` · ${time12(d.eventTime)}`}</p>
          <Countdown details={d} className="st-countdown" />
        </header>

        <div className="st-wrap">
          {d.message && <p className="st-message">{d.message}</p>}

          <section aria-labelledby="st-where">
            <h2 id="st-where">Where</h2>
            <h3 className="st-venue">{d.venue.name}</h3>
            {d.venue.address && <p>{d.venue.address}</p>}
            <MapLink venue={d.venue} />
          </section>

          {d.schedule.length > 0 && (
            <section aria-labelledby="st-program">
              <h2 id="st-program">Program</h2>
              <ol className="st-schedule">
                {d.schedule.map((s, i) => <li key={i}><span>{time12(s.time)}</span><span>{s.label}</span></li>)}
              </ol>
            </section>
          )}

          {(d.escort || traditions.length > 0) && (
            <section aria-labelledby="st-court">
              <h2 id="st-court">The court</h2>
              {d.escort && <><h3 className="st-kicker">Escort</h3><p className="st-escort">{d.escort}</p></>}
              {traditions.map((t) => (
                <div key={t.key} className="st-list">
                  <h3 className="st-kicker">{t.label}</h3>
                  <ol>{d[t.key]!.map((n, i) => <li key={i}>{n}</li>)}</ol>
                </div>
              ))}
            </section>
          )}

          <AttireSection events={events} dressCode={d.dressCode} id="st-attire" kicker="st-kicker" />

          <MoreSections details={d} events={events} id="st-more" kicker="st-kicker" />
          <GiftsSection events={events} note={d.giftsNote} qr={giftQr} id="st-gifts" kicker="st-kicker" />

          <Photos photos={photos} title={debut.title(d)} className="st-photos" layout={events?.galleryLayout} />
          <GuestGallery events={events} kicker="st-kicker" />

          {d.hostedBy && (
            <section aria-labelledby="st-host">
              <h2 id="st-host">Hosted by</h2>
              <p className="st-escort">{d.hostedBy}</p>
            </section>
          )}

          {rsvpSlot && (
            <section aria-labelledby="st-rsvp">
              <h2 id="st-rsvp">Kindly reply{d.rsvpDeadline && ` by ${longDate(d.rsvpDeadline)}`}</h2>
              {rsvpSlot}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

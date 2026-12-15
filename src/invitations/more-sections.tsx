// Optional sections after Attire & motif, placed once by every layout with its own classes: entourage, other events, livestream.
import React from 'react';
import { cls, type Frame } from './event-parts';
import type { EventData } from './event-view';

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-PH', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
const fmtTime = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

// The main event is in Philippine time; guests elsewhere also see their own time (after hydration, so the server markup matches)
function Livestream({ details, live, id, className, headingClass, before }: { details: any; live: { url: string; note?: string } } & Frame) {
  const date: string | undefined = details?.eventDate, time: string | undefined = details?.eventTime;
  const [mine, setMine] = React.useState('');
  React.useEffect(() => {
    if (!date || !time || Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Manila') return;
    const at = new Date(`${date}T${time}:00+08:00`);
    if (!Number.isNaN(at.getTime())) setMine(at.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }));
  }, [date, time]);
  return (
    <section className={cls('inv-ev inv-livestream', className)} aria-labelledby={id}>
      {before}
      <h2 id={id} className={headingClass}>Livestream</h2>
      <div className="inv-ev-body">
        {date && <p>{fmtDate(date)}{time ? `, ${fmtTime(time)}` : ''}{time ? ' Philippine time' : ''}{mine && ` (your time: ${mine})`}</p>}
        {live.note && <p>{live.note}</p>}
        <p><a href={live.url} target="_blank" rel="noopener noreferrer" className="inv-ev-link">Watch the livestream<span className="sr-only"> (opens in a new tab)</span></a></p>
      </div>
    </section>
  );
}

export function MoreSections({ details, events, id, className, headingClass, kicker, before }: { details: any; events?: EventData } & Frame) {
  const groups: { role: string; names: string[] }[] = Array.isArray(details?.entourage) ? details.entourage : [];
  const others = events?.extraEvents ?? [];
  const live = events?.livestream;
  // Only the first section shown carries the layout's divider
  return (
    <>
      {groups.length > 0 && (
        <section className={cls('inv-ev inv-entourage', className)} aria-labelledby={id}>
          {before}
          <h2 id={id} className={headingClass}>Entourage</h2>
          <div className="inv-ev-body inv-entourage-grid">
            {groups.map((g, i) => (
              <div key={i}>
                <h3 className={kicker}>{g.role}</h3>
                <ul>{g.names.map((n, j) => <li key={j}>{n}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className={cls('inv-ev inv-other-events', className)} aria-labelledby={`${id}-events`}>
          {groups.length ? undefined : before}
          <h2 id={`${id}-events`} className={headingClass}>Other events</h2>
          <ul className="inv-ev-body">
            {others.map((e) => (
              <li key={e.id}>
                <h3 className={kicker}>{e.label}</h3>
                <p>{fmtDate(e.date)}{e.time ? `, ${fmtTime(e.time)}` : ''}</p>
                <p>{e.venue}{e.address ? `, ${e.address}` : ''}</p>
                {e.mapUrl && <p><a href={e.mapUrl} target="_blank" rel="noopener noreferrer" className="inv-ev-link">View map<span className="sr-only"> for {e.label} (opens in a new tab)</span></a></p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {live && <Livestream details={details} live={live} id={`${id}-live`} className={className} headingClass={headingClass} kicker={kicker} before={groups.length || others.length ? undefined : before} />}
    </>
  );
}

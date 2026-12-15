// Optional sections after Attire & motif, placed once by every layout with its own classes. Later features add to it.
import { cls, type Frame } from './event-parts';
import type { EventData } from './event-view';

export function MoreSections({ details, id, className, headingClass, kicker, before }: { details: any; events?: EventData } & Frame) {
  const groups: { role: string; names: string[] }[] = Array.isArray(details?.entourage) ? details.entourage : [];
  if (!groups.length) return null;
  return (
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
  );
}

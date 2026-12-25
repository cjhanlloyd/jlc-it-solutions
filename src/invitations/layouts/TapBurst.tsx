// Sparks thrown from the middle of the parent when it is tapped; n counts the taps, so each one replays.
import type { CSSProperties } from 'react';
import './tapburst.css';

export default function TapBurst({ n }: { n: number }) {
  return n ? (
    <span key={n} className="tapburst" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--turn': `${i * 36 + 12}deg`, '--far': i % 2 ? '34px' : '56px' } as CSSProperties} />)}
    </span>
  ) : null;
}

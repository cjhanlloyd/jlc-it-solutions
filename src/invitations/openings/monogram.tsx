// Monogram: an embossed stamp presses in, its letters unlace, and the folded page opens out.
import type { CSSProperties } from 'react';
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './monogram.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

export default function Monogram({ card, scheme, style, initials, greeting, phase }: SceneProps) {
  const letters = Array.from(initials || '❦').slice(0, 5);
  return (
    <div className="op-mo" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-mo-art" aria-hidden="true">
        <div className="op-mo-page"><i className="op-mo-pt" /><i className="op-mo-pb" /></div>
        <div className="op-mo-stamp">
          {letters.map((l, i) => <span key={i} className="op-mo-l" style={{ '--d': i - (letters.length - 1) / 2 } as CSSProperties}>{l}</span>)}
        </div>
      </div>
    </div>
  );
}

// Confetti: a party popper bursts, and the confetti flutters up and settles round the headline.
import type { CSSProperties } from 'react';
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './confetti.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

// Where each piece lands (px from the popper's mouth) and how far it has turned
const PIECES = [[-130, -60, 5], [-100, -110, -83], [-60, -135, 42], [-20, -95, -136], [20, -140, -123], [60, -100, 114], [100, -125, -112], [130, -70, 27], [-115, -30, 138], [115, -20, -131], [-80, -70, 99], [80, -65, -51], [-35, -120, -141], [40, -75, -116], [-5, -150, 62], [0, -55, 54]].map(([x, y, r]) => ({ '--x': `${x}px`, '--y': `${y}px`, '--r': `${r}deg` }) as CSSProperties);

export default function Confetti({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-cf" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-cf-words" />
      <div className="op-cf-art" aria-hidden="true">
        <i className="op-cf-popper" />
        {PIECES.map((s, i) => <i key={i} className="op-cf-pc" style={s} />)}
      </div>
    </div>
  );
}

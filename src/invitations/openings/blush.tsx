// Blush: a rose opens petal by petal, and its centre shows the debutante's name.
import type { CSSProperties } from 'react';
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './blush.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

const PETALS = Array.from({ length: 8 }, (_, i) => ({ '--r': `${i * 45}deg`, '--i': i }) as CSSProperties);

export default function Blush({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-bl" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-bl-art" aria-hidden="true">
        {PETALS.map((s, i) => <i key={i} className="op-bl-petal" style={s} />)}
        <p className="op-bl-name" aria-hidden="true">{card.headline || 'You are invited'}</p>
      </div>
    </div>
  );
}

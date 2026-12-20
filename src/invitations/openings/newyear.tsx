// New Year (promo, plays on its own): a quick 3-2-1, then a firework bursts and the offer lights up.
import type { CSSProperties } from 'react';
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './newyear.css';

export const ms = 1500; // + the stage's 300 ms fade = 1.8 s

// Where each spark ends up (px from the burst point): two rings
const SPARKS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2, r = i % 2 ? 80 : 130;
  return { '--x': `${Math.round(Math.cos(a) * r)}px`, '--y': `${Math.round(Math.sin(a) * r)}px` } as CSSProperties;
});

export default function NewYear({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-ny" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-ny-words" />
      <div className="op-ny-art" aria-hidden="true">
        {['3', '2', '1'].map((n) => <i key={n} className="op-ny-n">{n}</i>)}
        {SPARKS.map((s, i) => <i key={i} className="op-ny-sp" style={s} />)}
      </div>
    </div>
  );
}

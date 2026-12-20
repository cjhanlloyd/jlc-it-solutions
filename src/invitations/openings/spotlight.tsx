// Spotlight (promo, plays on its own): a beam sweeps across a dark stage and lands on the business name.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './spotlight.css';

export const ms = 1400; // + the stage's 300 ms fade = 1.7 s

export default function Spotlight({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-sp" data-phase={phase} style={schemeVars(scheme, style)}>
      <i className="op-sp-beam" aria-hidden="true" />
      <Words card={card} greeting={greeting} className="op-sp-words" />
      <div className="op-sp-art" aria-hidden="true" />
    </div>
  );
}

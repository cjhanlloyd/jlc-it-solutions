// The Reveal (promo, plays on its own): a beam of light sweeps across a dark card and leaves it lit, above the card text.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './reveal.css';

export const ms = 1200; // + the stage's 300 ms fade = 1.5 s

export default function Reveal({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-rv" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-rv-words" />
      <div className="op-rv-art" aria-hidden="true">
        <i className="op-rv-card"><b className="op-rv-veil" /></i>
      </div>
    </div>
  );
}

// Launch (promo, plays on its own): a ribbon across the page is cut at its knot, and both ends fall away to the shop.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './launch.css';

export const ms = 1400; // + the stage's 300 ms fade = 1.7 s

export default function Launch({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-ln" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-ln-words" />
      <div className="op-ln-art" aria-hidden="true">
        <i className="op-ln-l" />
        <i className="op-ln-r" />
        <i className="op-ln-knot" />
        <i className="op-ln-snip" />
      </div>
    </div>
  );
}

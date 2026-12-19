// Noel (promo, plays on its own): the bow slips, the ribbons untie, the lid flies off, snow falls and the greeting settles in.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './noel.css';

export const ms = 1400; // + the stage's 300 ms fade = 1.7 s

// [left %, delay s]: each lands by 1.4 s
const SNOW = [[10, .3], [24, .4], [37, .32], [50, .45], [63, .35], [76, .42], [88, .3], [44, .38]];

export default function Noel({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-nl" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-nl-words" />
      <div className="op-nl-box" aria-hidden="true">
        <div className="op-nl-base" />
        <div className="op-nl-lid" />
        <div className="op-nl-rib op-nl-v" />
        <div className="op-nl-rib op-nl-h" />
        <div className="op-nl-bow" />
      </div>
      {SNOW.map(([left, delay]) => <span key={left} className="op-nl-snow" aria-hidden="true" style={{ left: `${left}%`, animationDelay: `${delay}s` }} />)}
    </div>
  );
}

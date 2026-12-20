// Pastel: three balloons lift the cover photo (a primary-colour block when there is none) up and away, with a few more drifting past.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './pastel.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

// [left %, delay s]
const DRIFT = [[12, .2], [30, .5], [68, .3], [86, .6]];

export default function Pastel({ card, scheme, style, cover, greeting, phase }: SceneProps) {
  return (
    <div className="op-ps" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-ps-art" aria-hidden="true">
        <i className="op-ps-b" /><i className="op-ps-b" /><i className="op-ps-b" />
        <div className="op-ps-card">{cover ? <img className="op-ps-photo" src={cover} alt="" /> : <div className="op-ps-block" />}</div>
      </div>
      {DRIFT.map(([left, delay]) => <i key={left} className="op-ps-d" aria-hidden="true" style={{ left: `${left}%`, animationDelay: `${delay}s` }} />)}
    </div>
  );
}

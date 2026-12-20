// Golden: a foil shimmer sweeps a medallion showing the age (a star when there is none), which then rings open and fades.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './golden.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

export default function Golden({ card, scheme, style, age, greeting, phase }: SceneProps) {
  return (
    <div className="op-gd" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-gd-art" aria-hidden="true">
        <div className="op-gd-disc"><span className="op-gd-mark">{age != null ? age : '★'}</span></div>
        <i className="op-gd-sheen" />
        <i className="op-gd-ring" />
      </div>
    </div>
  );
}

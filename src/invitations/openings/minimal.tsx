// Minimal: a single ink line draws the initials (an ornament when there are none), then the page fades up.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './minimal.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

export default function Minimal({ card, scheme, style, initials, greeting, phase }: SceneProps) {
  return (
    <div className="op-mn" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-mn-art" aria-hidden="true">
        <span className="op-mn-mark">{initials || '❦'}</span>
        <i className="op-mn-wipe" />
        <i className="op-mn-line" />
      </div>
    </div>
  );
}

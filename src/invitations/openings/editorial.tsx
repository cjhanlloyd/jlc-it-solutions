// Editorial: a magazine cover with the names as the headline; the cover page turns.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './editorial.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

export default function Editorial({ card, scheme, style, initials, greeting, phase }: SceneProps) {
  return (
    <div className="op-ed" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-ed-mag" aria-hidden="true">
        <div className="op-ed-page" />
        <div className="op-ed-cover">
          <span className="op-ed-title">{initials || '❦'}</span>
          <i /><i /><i />
        </div>
      </div>
    </div>
  );
}

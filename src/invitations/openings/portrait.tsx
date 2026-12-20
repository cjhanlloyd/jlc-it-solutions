// Portrait: an instant photo develops from grey to the cover photo (a primary-colour block when there is none), then grows into the page.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './portrait.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

export default function Portrait({ card, scheme, style, cover, greeting, phase }: SceneProps) {
  return (
    <div className="op-pt" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-pt-card" aria-hidden="true">
        <div className="op-pt-pic">
          {cover ? <img className="op-pt-photo" src={cover} alt="" /> : <div className="op-pt-block" />}
          <div className="op-pt-grey" />
        </div>
      </div>
    </div>
  );
}

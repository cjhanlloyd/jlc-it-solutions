// Modern: bold diagonal colour panels slide apart and the names snap into place.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './modern.css';

export const ms = 1500; // + the stage's 300 ms fade = 1.8 s

export default function Modern({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-md" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-md-band" aria-hidden="true">
        <div className="op-md-a" />
        <div className="op-md-b" />
        <span className="op-md-name">{card.headline}</span>
      </div>
    </div>
  );
}

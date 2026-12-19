// Classic: a wax-sealed envelope. The seal breaks, the flap folds back, the card rises out and grows into the page.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './classic.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

export default function Classic({ card, scheme, style, initials, greeting, phase }: SceneProps) {
  const mark = initials || '❦';
  return (
    <div className="op-cl" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-cl-env" aria-hidden="true">
        <div className="op-cl-body" />
        <div className="op-cl-rise"><div className="op-cl-card"><span>{mark}</span></div></div>
        <div className="op-cl-front" />
        <div className="op-cl-flap" />
        <span className="op-cl-seal">{mark}</span>
      </div>
    </div>
  );
}

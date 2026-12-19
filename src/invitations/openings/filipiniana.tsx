// Filipiniana: two capiz shutters swing open on warm light while sampaguita petals drift down.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './filipiniana.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

const panes = Array.from({ length: 18 }, (_, i) => <i key={i} />);
// [left %, delay s]: staggered so they land by 1.8 s
const petals = [[12, .3], [27, .5], [41, .35], [55, .45], [68, .3], [80, .5], [90, .4], [34, .4]];

export default function Filipiniana({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-fi" data-phase={phase} style={schemeVars(scheme, style)}>
      <div className="op-fi-shutter op-fi-l" aria-hidden="true">{panes}</div>
      <div className="op-fi-shutter op-fi-r" aria-hidden="true">{panes}</div>
      {petals.map(([left, delay]) => <span key={left} className="op-fi-petal" aria-hidden="true" style={{ left: `${left}%`, animationDelay: `${delay}s` }} />)}
      <Words card={card} greeting={greeting} className="op-fade" />
    </div>
  );
}

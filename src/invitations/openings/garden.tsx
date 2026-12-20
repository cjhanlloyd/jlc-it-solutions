// Garden: vines part like a garden gate as the flowers bloom.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './garden.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

const FLOWERS = [[14, 20], [38, 62], [62, 24], [86, 58], [50, 8]];

export default function Garden({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-gd" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-gd-gate" aria-hidden="true">
        <div className="op-gd-half op-gd-l" />
        <div className="op-gd-half op-gd-r" />
        {FLOWERS.map(([x, y]) => <i key={x} className="op-gd-flower" style={{ left: `${x}%`, top: `${y}%` }} />)}
      </div>
    </div>
  );
}

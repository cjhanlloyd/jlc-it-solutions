// Starlight: twinkling stars; lines link the brightest into "18" (always, it is a debut design), then the sky rushes past.
import type { CSSProperties } from 'react';
import type { SceneProps } from '.';
import { displaySafe, isDark } from '../../../shared/invitation-style';
import { schemeVars } from '../parts';
import Words from './Words';
import './starlight.css';

export const ms = 1800; // + the stage's 300 ms fade = 2.1 s

// The 1, then the 8's upper and lower loops, in a 120 x 130 box
const STROKES = [
  [[14, 24], [30, 10], [30, 120]],
  [[80, 10], [64, 22], [64, 46], [80, 58], [96, 46], [96, 22], [80, 10]],
  [[80, 58], [60, 72], [60, 106], [80, 120], [100, 106], [100, 72], [80, 58]],
];
const SEGMENTS = STROKES.flatMap((s) => s.slice(1).map((p, i) => [s[i], p]));
const VERTICES = [...new Set(STROKES.flat().map(String))].map((p) => p.split(',').map(Number));
// [x %, y %, delay s]
const STARS = [[8, 12, 0], [22, 30, .9], [35, 8, .4], [52, 18, 1.6], [70, 9, .2], [88, 22, 1.1], [93, 44, .6], [6, 52, 1.4],
  [14, 74, .3], [30, 88, 1.8], [48, 80, .7], [64, 92, 1.2], [80, 76, .1], [92, 64, 1.5], [40, 62, 2], [74, 38, .8]];

export default function Starlight({ card, scheme, style, greeting, phase }: SceneProps) {
  // Like the Starlight page: the darker of background and text is the sky, the lighter its type
  const [sky, ink] = isDark(scheme.background, scheme.text) ? [scheme.background, scheme.text] : [scheme.text, scheme.background];
  const vars = { ...schemeVars(scheme, style), '--sky': sky, '--ink': ink, '--gold': displaySafe(scheme.accent, sky) } as CSSProperties;
  return (
    <div className="op-st" data-phase={phase} style={vars}>
      <div className="op-st-sky" aria-hidden="true">
        {STARS.map(([x, y, d]) => <i key={`${x}-${y}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s` }} />)}
        <svg className="op-st-18" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true">
          {SEGMENTS.map(([[x1, y1], [x2, y2]], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} style={{ transitionDelay: `${i * 55}ms` }} />)}
          {VERTICES.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" />)}
        </svg>
      </div>
      <Words card={card} greeting={greeting} className="op-fade" />
    </div>
  );
}

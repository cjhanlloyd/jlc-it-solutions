// Art Deco: gilded double doors slide apart as a sunburst fan opens from the centre.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './artdeco.css';

export const ms = 1700; // + the stage's 300 ms fade = 2.0 s

export default function ArtDeco({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-ad" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fade" />
      <div className="op-ad-art" aria-hidden="true">
        <i className="op-ad-fan" />
        <i className="op-ad-door op-ad-l" />
        <i className="op-ad-door op-ad-r" />
      </div>
    </div>
  );
}

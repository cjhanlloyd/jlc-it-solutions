// Menu Drop (promo, plays on its own): a stack of menu cards fans out into a row above the card text.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './menudrop.css';

export const ms = 1200; // + the stage's 300 ms fade = 1.5 s

export default function MenuDrop({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-mdp" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-mdp-words" />
      <div className="op-mdp-art" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((n) => <i key={n} className={`op-mdp-c op-mdp-c${n}`} />)}
      </div>
    </div>
  );
}

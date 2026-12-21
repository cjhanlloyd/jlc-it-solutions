// Book a Slot (promo, plays on its own): a calendar page turns away and a date gets ticked, above the card text.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './bookslot.css';

export const ms = 1200; // + the stage's 300 ms fade = 1.5 s

export default function BookSlot({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-bk" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-bk-words" />
      <div className="op-bk-art" aria-hidden="true">
        <i className="op-bk-page"><b /></i>
        <i className="op-bk-leaf" />
        <i className="op-bk-tick" />
      </div>
    </div>
  );
}

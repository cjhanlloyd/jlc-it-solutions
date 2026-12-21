// Flash Sale (promo, plays on its own): a price tag is slashed in two and the halves fall apart, leaving the card text.
import type { SceneProps } from '.';
import { schemeVars } from '../parts';
import Words from './Words';
import './flashsale.css';

export const ms = 1300; // + the stage's 300 ms fade = 1.6 s

export default function FlashSale({ card, scheme, style, greeting, phase }: SceneProps) {
  return (
    <div className="op-fs" data-phase={phase} style={schemeVars(scheme, style)}>
      <Words card={card} greeting={greeting} className="op-fs-words" />
      <div className="op-fs-art" aria-hidden="true">
        <i className="op-fs-l"><b>SALE</b></i>
        <i className="op-fs-r"><b>SALE</b></i>
        <i className="op-fs-cut" />
      </div>
    </div>
  );
}

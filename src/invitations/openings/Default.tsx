// The fallback opening for every design without its own scene: a closed invitation, two panels meeting at a sealed seam.
import type { SceneProps } from '.';

export const ms = 600; // + the stage's 300 ms fade = today's 900 ms opening

export default function Default({ card, initials, greeting, phase }: SceneProps) {
  return (
    <div className={`intro-cover${phase === 'opening' ? ' is-opening' : ''}`}>
      <div className="intro-panel intro-top">
        {greeting && <p className="intro-greeting">Dear {greeting},</p>}
        {card.kicker && <p className="intro-kicker">{card.kicker}</p>}
        <h2 className="intro-names">{card.headline || 'You are invited'}</h2>
        {card.dateLine && <p className="intro-date">{card.dateLine}</p>}
      </div>
      <div className="intro-panel intro-bottom" />
      <span className="intro-seal" aria-hidden="true">{initials || '❦'}</span>
    </div>
  );
}

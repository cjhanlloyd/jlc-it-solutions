// The card text every scene shows above its centrepiece: real text, styled like Default's (stage.css).
import type { SceneProps } from '.';

export default function Words({ card, greeting, className = '' }: Pick<SceneProps, 'card' | 'greeting'> & { className?: string }) {
  return (
    <div className={`op-words ${className}`}>
      {greeting && <p className="intro-greeting">Dear {greeting},</p>}
      {card.kicker && <p className="intro-kicker">{card.kicker}</p>}
      <h2 className="intro-names">{card.headline || 'You are invited'}</h2>
      {card.dateLine && <p className="intro-date">{card.dateLine}</p>}
    </div>
  );
}

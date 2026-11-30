import type { Card } from '../../engine/cards';
import { rankLabel } from '../../engine/cards';

export function CardFace({ card, down, big }: { card?: Card | null; down?: boolean; big?: boolean }) {
  const cls = `card${big ? ' big' : ''}`;
  if (down || !card) return <div className={`${cls} back`} role="img" aria-label="face-down card" />;
  if (card.kind === 'joker') return <div className={`${cls} joker`} role="img" aria-label="joker">🃏</div>;
  const red = card.suit === '♥' || card.suit === '♦';
  return (
    <div className={`${cls}${red ? ' red' : ''}`} role="img" aria-label={`${rankLabel(card.rank)}${card.suit}`}>
      <span className="rank">{rankLabel(card.rank)}</span>
      <span className="suit">{card.suit}</span>
    </div>
  );
}

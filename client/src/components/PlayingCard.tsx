import type { Card } from '@pixel-blackjack/shared';

const SUIT_SYMBOL: Record<Card['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣'
};

interface PlayingCardProps {
  card: Card;
  compact?: boolean;
  index?: number;
}

export function PlayingCard({ card, compact = false, index = 0 }: PlayingCardProps) {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const overlapClass = index === 0 ? '' : compact ? '-ml-3' : '-ml-4';
  const sizeClass = compact
    ? 'w-7 h-10 text-[9px] rounded-[3px]'
    : 'w-11 h-16 sm:w-12 sm:h-[68px] text-[11px] rounded-[4px]';

  if (card.hidden) {
    return (
      <div
        className={`anim-card-in relative shrink-0 ${sizeClass} ${overlapClass} border-2 border-[#0b1020] bg-[#7f1d1d] shadow-[0_3px_0_rgba(0,0,0,0.55)] flex items-center justify-center overflow-hidden`}
      >
        <div
          className="w-[78%] h-[80%] border border-[#f5c542] flex items-center justify-center"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(245,197,66,0.22) 0px, rgba(245,197,66,0.22) 2px, transparent 2px, transparent 5px)'
          }}
        >
          <span className="text-[#f5c542] font-pixel text-[8px]">★</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`anim-card-in relative shrink-0 ${sizeClass} ${overlapClass} border-2 border-[#0f172a] bg-[#fffdf5] shadow-[0_3px_0_rgba(0,0,0,0.5)] flex flex-col justify-between p-[3px] leading-none font-pixel ${
        isRed ? 'text-red-600' : 'text-slate-900'
      }`}
    >
      <div className="flex items-start justify-between">
        <span className={compact ? 'text-[8px]' : 'text-[10px]'}>{card.rank}</span>
        {!compact && <span className="text-[9px]">{SUIT_SYMBOL[card.suit]}</span>}
      </div>
      <div className={`text-center ${compact ? 'text-[12px] -mt-1' : 'text-[18px]'}`}>
        {SUIT_SYMBOL[card.suit]}
      </div>
      {!compact && (
        <div className="text-right text-[9px] opacity-85 rotate-180">{card.rank}</div>
      )}
    </div>
  );
}

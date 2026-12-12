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
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const overlapClass = index === 0 ? '' : compact ? '-ml-3' : '-ml-4';
  const sizeClass = compact
    ? 'w-8 h-11 rounded-[6px]'
    : 'w-12 h-[70px] sm:w-[54px] sm:h-[78px] rounded-[8px]';

  if (card.hidden) {
    return (
      <div
        className={`anim-card-in relative shrink-0 ${sizeClass} ${overlapClass} bg-white p-[2.5px] shadow-[0_6px_14px_rgba(0,0,0,0.48)] border border-slate-300`}
      >
        <div
          className="w-full h-full rounded-[4.5px] bg-gradient-to-br from-[#991b1b] via-[#7f1d1d] to-[#450a0a] border border-amber-300/70 flex items-center justify-center relative overflow-hidden"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(251,191,36,0.16) 0px, rgba(251,191,36,0.16) 1.5px, transparent 1.5px, transparent 6px), repeating-linear-gradient(-45deg, rgba(251,191,36,0.16) 0px, rgba(251,191,36,0.16) 1.5px, transparent 1.5px, transparent 6px)'
          }}
        >
          <div className="w-5 h-5 rounded-full border border-amber-300/80 bg-[#5c1111]/90 flex items-center justify-center">
            <span className="text-amber-300 text-[9px] font-display font-bold">♠</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`anim-card-in relative shrink-0 ${sizeClass} ${overlapClass} bg-gradient-to-b from-white via-[#fcfbf7] to-[#f1ede1] border border-slate-300/90 shadow-[0_6px_14px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col justify-between p-1 leading-none font-sans font-extrabold ${
        isRed ? 'text-[#c81e1e]' : 'text-[#111827]'
      }`}
    >
      {/* Top-left rank & suit */}
      <div className="flex flex-col items-center self-start leading-none">
        <span className={compact ? 'text-[10px] tracking-tighter' : 'text-[13px] tracking-tighter'}>
          {card.rank}
        </span>
        {!compact && <span className="text-[10px] -mt-[1px]">{SUIT_SYMBOL[card.suit]}</span>}
      </div>

      {/* Center suit emblem (with subtle royal frame on face cards) */}
      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none ${
          compact ? 'pt-2' : ''
        }`}
      >
        {isFace && !compact ? (
          <div
            className={`w-7 h-10 rounded border flex flex-col items-center justify-center ${
              isRed
                ? 'border-red-200 bg-red-50/60'
                : 'border-slate-200 bg-slate-100/70'
            }`}
          >
            <span className="text-[16px] leading-none">{SUIT_SYMBOL[card.suit]}</span>
            <span className="text-[8px] font-display opacity-75">{card.rank}</span>
          </div>
        ) : (
          <span className={compact ? 'text-[15px]' : 'text-[24px]'}>
            {SUIT_SYMBOL[card.suit]}
          </span>
        )}
      </div>

      {/* Bottom-right mirrored index */}
      {!compact && (
        <div className="flex flex-col items-center self-end leading-none rotate-180 opacity-85">
          <span className="text-[11px] tracking-tighter">{card.rank}</span>
        </div>
      )}
    </div>
  );
}

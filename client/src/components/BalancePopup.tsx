import { useEffect, useState } from 'react';
import type { BalanceRequestPopup } from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { PlayerSprite } from './PixelSprite';

interface BalancePopupProps {
  request: BalanceRequestPopup;
  selfBalance: number;
  onRespond: (requestId: string, allow: boolean) => void;
}

export function BalancePopup({ request, selfBalance, onRespond }: BalancePopupProps) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((request.expiresAt - Date.now()) / 1000))
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((request.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    }, 250);
    return () => clearInterval(id);
  }, [request.expiresAt]);

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[360px] pixel-panel-gold p-4 shadow-2xl">
      <div className="flex items-center gap-3 mb-3.5">
        <div className="w-12 h-12 rounded-full bg-slate-900 border border-amber-400/60 flex items-center justify-center shrink-0 overflow-hidden">
          <PlayerSprite avatar={request.fromAvatar} mood="thinking" size={44} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-xs uppercase tracking-wider text-amber-300 truncate">
            {request.fromUsername} asks
          </div>
          <div className="text-sm text-slate-200 leading-snug">
            &quot;Can I see how much money you have?&quot;
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold shrink-0">
          {secondsLeft}s
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onRespond(request.requestId, true);
          }}
          className="pixel-btn py-2.5 bg-gradient-to-b from-emerald-500 to-emerald-700 text-xs font-extrabold text-white"
        >
          Show (€{selfBalance})
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onRespond(request.requestId, false);
          }}
          className="pixel-btn py-2.5 bg-slate-700 hover:bg-slate-600 text-xs font-bold text-slate-200"
        >
          Keep Secret
        </button>
      </div>
    </div>
  );
}

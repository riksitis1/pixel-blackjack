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
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[360px] pixel-panel-gold p-3.5 shadow-2xl">
      <div className="flex items-center gap-3 mb-3">
        <div className="bg-[#0a1122] border-2 border-gold/60 p-1 shrink-0">
          <PlayerSprite avatar={request.fromAvatar} mood="thinking" size={40} />
        </div>
        <div className="min-w-0">
          <div className="font-pixel text-[10px] text-gold truncate">
            {request.fromUsername} ASKS:
          </div>
          <div className="font-retro text-lg text-slate-200 leading-tight">
            &quot;Can I see how much money you have?&quot;
          </div>
        </div>
        <span className="font-pixel text-[10px] text-amber-300 shrink-0">{secondsLeft}s</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onRespond(request.requestId, true);
          }}
          className="pixel-btn py-2 bg-emerald-600 hover:bg-emerald-500 font-pixel text-[9px] text-white"
        >
          SHOW (€{selfBalance})
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.play('click');
            onRespond(request.requestId, false);
          }}
          className="pixel-btn py-2 bg-slate-700 hover:bg-slate-600 font-pixel text-[9px] text-slate-200"
        >
          KEEP SECRET
        </button>
      </div>
    </div>
  );
}

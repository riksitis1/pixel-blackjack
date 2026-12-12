import { useState } from 'react';
import type { PublicPlayerState } from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { PlayerSprite } from './PixelSprite';

interface PlayerPopoverProps {
  target: PublicPlayerState;
  selfBalance: number;
  selfIsHost: boolean;
  revealedBalance?: number;
  onClose: () => void;
  onGiveMoney: (targetUserId: string, amount: number) => Promise<string | null>;
  onAskMoney: (targetUserId: string) => Promise<string | null>;
  onKick: (targetUserId: string) => void;
}

const QUICK_GIFTS = [10, 25, 50, 100, 250];

export function PlayerPopover({
  target,
  selfBalance,
  selfIsHost,
  revealedBalance,
  onClose,
  onGiveMoney,
  onAskMoney,
  onKick
}: PlayerPopoverProps) {
  const [amount, setAmount] = useState<number>(Math.min(50, Math.max(0, selfBalance)));
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGive = async () => {
    soundEngine.play('click');
    setBusy(true);
    setFeedback(null);
    const err = await onGiveMoney(target.userId, Math.floor(amount));
    setBusy(false);
    if (err) {
      setFeedback({ text: err, isError: true });
    } else {
      onClose();
    }
  };

  const handleAsk = async () => {
    soundEngine.play('click');
    setBusy(true);
    setFeedback(null);
    const err = await onAskMoney(target.userId);
    setBusy(false);
    if (err) {
      setFeedback({ text: err, isError: true });
    } else {
      setFeedback({ text: `Asked ${target.username} to show their balance!`, isError: false });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] pixel-panel-gold p-4 space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-1 bg-[#0a1122] border-2 border-slate-600">
              <PlayerSprite avatar={target.avatar} mood={target.mood} size={44} />
            </div>
            <div>
              <div className="font-pixel text-[11px] text-gold">{target.username}</div>
              <div className="font-retro text-base text-slate-300">
                {revealedBalance !== undefined
                  ? `Revealed: €${revealedBalance}`
                  : target.isSpectating
                    ? 'Broke (€0) — needs bailout!'
                    : 'Balance: €??? (Private)'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn px-2.5 py-1 bg-slate-800 font-pixel text-[10px] text-slate-300"
          >
            ✕
          </button>
        </div>

        {/* Ask to Show Money */}
        <button
          type="button"
          disabled={busy || !target.isConnected}
          onClick={handleAsk}
          className="pixel-btn w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 font-pixel text-[10px] text-white"
        >
          👁 ASK TO SHOW MONEY
        </button>

        {/* Give Money */}
        <div className="p-3 bg-[#0a1122] border-2 border-slate-700 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-pixel text-[9px] text-emerald-300">GIVE MONEY</span>
            <span className="font-retro text-base text-slate-400">
              Your wallet: €{selfBalance}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_GIFTS.map((val) => (
              <button
                key={val}
                type="button"
                disabled={val > selfBalance}
                onClick={() => {
                  soundEngine.play('chip');
                  setAmount(val);
                }}
                className={`px-2 py-1 border-2 font-retro text-base ${
                  amount === val
                    ? 'bg-emerald-700 border-emerald-300 text-white'
                    : 'bg-[#121c33] border-slate-600 text-slate-200 disabled:opacity-35'
                }`}
              >
                €{val}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={selfBalance}
              value={amount || ''}
              onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              className="w-24 px-2 py-1.5 bg-[#070d19] border-2 border-slate-600 font-retro text-xl text-emerald-300"
            />
            <button
              type="button"
              disabled={busy || amount < 1 || amount > selfBalance}
              onClick={handleGive}
              className="pixel-btn flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 font-pixel text-[10px] text-white"
            >
              SEND €{amount}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-2 border-2 font-retro text-base ${
              feedback.isError
                ? 'bg-red-950 border-red-500 text-red-200'
                : 'bg-emerald-950 border-emerald-500 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {selfIsHost && (
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onKick(target.userId);
              onClose();
            }}
            className="w-full py-1.5 bg-red-950/80 hover:bg-red-900 border-2 border-red-700 font-pixel text-[9px] text-red-200"
          >
            HOST: KICK PLAYER
          </button>
        )}
      </div>
    </div>
  );
}

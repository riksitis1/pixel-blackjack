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
      className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[350px] pixel-panel-gold p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-slate-900 border border-slate-600 flex items-center justify-center overflow-hidden">
              <PlayerSprite avatar={target.avatar} mood={target.mood} size={50} />
            </div>
            <div>
              <div className="font-bold text-base text-amber-200">{target.username}</div>
              <div className="text-xs font-medium text-slate-300">
                {revealedBalance !== undefined
                  ? `Revealed: €${revealedBalance}`
                  : target.isSpectating
                    ? 'Out of chips (€0) — needs bailout'
                    : 'Balance: €??? (Private)'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn w-8 h-8 flex items-center justify-center bg-slate-800 text-sm font-bold text-slate-300"
          >
            ✕
          </button>
        </div>

        {/* Ask to Show Money */}
        <button
          type="button"
          disabled={busy || !target.isConnected}
          onClick={handleAsk}
          className="pixel-btn w-full py-2.5 bg-gradient-to-b from-indigo-500 to-indigo-700 font-bold text-xs uppercase tracking-wider text-white"
        >
          👁 Ask to Show Money
        </button>

        {/* Give Money */}
        <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-700/70 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Send Chips
            </span>
            <span className="text-xs font-semibold text-slate-400">
              Wallet: €{selfBalance}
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
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                  amount === val
                    ? 'bg-emerald-600 border-emerald-300 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 disabled:opacity-35'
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
              className="w-24 px-3 py-2 rounded-xl bg-slate-900 border border-slate-600 text-base font-bold text-emerald-300 outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              disabled={busy || amount < 1 || amount > selfBalance}
              onClick={handleGive}
              className="pixel-btn flex-1 py-2 bg-gradient-to-b from-emerald-500 to-emerald-700 text-xs font-extrabold uppercase text-white"
            >
              Send €{amount}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-2.5 rounded-xl border text-xs font-semibold ${
              feedback.isError
                ? 'bg-red-950/90 border-red-500/70 text-red-200'
                : 'bg-emerald-950/90 border-emerald-500/70 text-emerald-200'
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
            className="w-full py-2 rounded-xl bg-red-950/80 hover:bg-red-900 border border-red-700/70 text-xs font-bold text-red-200"
          >
            Host: Kick Player
          </button>
        )}
      </div>
    </div>
  );
}

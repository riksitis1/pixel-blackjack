import { useState } from 'react';
import { AVATAR_PRESETS, type AvatarId, type LobbySettings, type RoomSnapshot } from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { PlayerSprite } from './PixelSprite';

interface LobbyViewProps {
  room: RoomSnapshot;
  onUpdateSettings: (partial: Partial<LobbySettings>) => void;
  onSetAvatar: (avatar: AvatarId) => void;
  onKick: (targetUserId: string) => void;
  onStart: () => Promise<string | null>;
  onLeave: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

const START_PRESETS = [250, 500, 1000, 2500];
const TARGET_PRESETS = [1000, 2000, 5000, 10000];

export function LobbyView({
  room,
  onUpdateSettings,
  onSetAvatar,
  onKick,
  onStart,
  onLeave,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx
}: LobbyViewProps) {
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const self = room.players.find((p) => p.userId === room.selfUserId);
  const isHost = Boolean(self?.isHost);

  const copyInvite = async (mode: 'code' | 'link') => {
    soundEngine.play('click');
    const text =
      mode === 'link'
        ? `${window.location.origin}/?room=${room.code}`
        : room.code;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      setCopiedMode(null);
    }
  };

  const handleStart = async () => {
    soundEngine.play('click');
    setStartError(null);
    const err = await onStart();
    if (err) setStartError(err);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col items-center casino-bg p-3 overflow-y-auto">
      <div className="w-full max-w-[480px] flex flex-col gap-3 pb-5">
        {/* Top Bar */}
        <div className="pixel-panel p-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onLeave();
            }}
            className="pixel-btn px-3 py-1.5 bg-slate-800 text-xs font-bold text-slate-200"
          >
            ← Leave
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => copyInvite('code')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-amber-400/60 text-amber-300 font-bold text-xs tracking-widest"
              title="Tap to copy lobby code"
            >
              <span>{room.code}</span>
              <span className="text-[10px] font-semibold text-emerald-400 tracking-normal">
                {copiedMode === 'code' ? 'Copied!' : 'Copy'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => copyInvite('link')}
              className="pixel-btn px-3 py-1.5 bg-gradient-to-b from-emerald-500 to-emerald-700 text-white text-xs font-bold"
              title="Copy direct join link for friends"
            >
              {copiedMode === 'link' ? 'Link Copied!' : 'Share'}
            </button>
          </div>

          <div className="flex gap-1">
            <button
              type="button"
              onClick={onToggleMusic}
              className={`pixel-btn px-2.5 py-1.5 text-xs font-bold ${
                musicOn ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              ♪
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`pixel-btn px-2.5 py-1.5 text-xs font-bold ${
                sfxOn ? 'bg-teal-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              🔊
            </button>
          </div>
        </div>

        {/* Players List */}
        <div className="pixel-panel-gold p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Table Seats ({room.players.length}/6)
            </h2>
            <span className="text-xs font-semibold text-slate-300">
              {isHost ? 'You are Host' : 'Waiting for Host...'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {room.players.map((p) => {
              const isSelf = p.userId === room.selfUserId;
              return (
                <div
                  key={p.userId}
                  className={`p-2 rounded-xl bg-slate-900/85 border flex items-center justify-between gap-1.5 ${
                    isSelf ? 'border-emerald-400/70' : 'border-slate-700/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerSprite avatar={p.avatar} mood="idle" size={40} />
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-white truncate">
                        {p.username}
                      </div>
                      <div className="text-[11px] font-semibold text-amber-300">
                        {p.isHost ? '★ Host' : isSelf ? 'You' : 'Ready'}
                      </div>
                    </div>
                  </div>
                  {isHost && !isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        onKick(p.userId);
                      }}
                      className="px-2 py-1 rounded-lg bg-red-950 hover:bg-red-800 border border-red-500/60 text-[10px] font-bold text-red-200 shrink-0"
                    >
                      Kick
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Avatar Picker */}
        <div className="pixel-panel p-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-2.5">
            Choose Your Character
          </div>
          <div className="grid grid-cols-4 gap-2">
            {AVATAR_PRESETS.map((preset) => {
              const selected = self?.avatar === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onSetAvatar(preset.id);
                  }}
                  className={`flex flex-col items-center p-2 rounded-xl border transition-all ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 shadow-sm'
                      : 'bg-slate-900/70 border-slate-700/70 hover:border-slate-500'
                  }`}
                >
                  <PlayerSprite avatar={preset.id} mood={selected ? 'cheer_clap' : 'idle'} size={42} />
                  <span className="text-[11px] font-semibold text-slate-200 mt-1 leading-none">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Game Rules / Settings */}
        <div className="pixel-panel p-4 space-y-3.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Table Rules
          </div>

          {/* Starting Money */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-sm font-semibold text-slate-300">Starting Bankroll</span>
              <span className="text-base font-extrabold text-emerald-400">
                €{room.settings.startingMoney}
              </span>
            </div>
            {isHost && (
              <div className="flex flex-wrap items-center gap-1.5">
                {START_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      soundEngine.play('chip');
                      const nextTarget =
                        room.settings.winTarget <= amt ? amt * 4 : room.settings.winTarget;
                      onUpdateSettings({ startingMoney: amt, winTarget: nextTarget });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                      room.settings.startingMoney === amt
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    €{amt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onUpdateSettings({
                      startingMoney: Math.max(100, room.settings.startingMoney - 50)
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold text-slate-200"
                >
                  -50
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    const nextStart = Math.min(10000, room.settings.startingMoney + 50);
                    onUpdateSettings({
                      startingMoney: nextStart,
                      winTarget: Math.max(room.settings.winTarget, nextStart + 100)
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold text-emerald-300"
                >
                  +50
                </button>
              </div>
            )}
          </div>

          {/* Win Target */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-sm font-semibold text-slate-300">Goal to Win</span>
              <span className="text-base font-extrabold text-amber-300">
                €{room.settings.winTarget}
              </span>
            </div>
            {isHost && (
              <div className="flex flex-wrap items-center gap-1.5">
                {TARGET_PRESETS.filter((t) => t > room.settings.startingMoney).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      soundEngine.play('chip');
                      onUpdateSettings({ winTarget: amt });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                      room.settings.winTarget === amt
                        ? 'bg-amber-500 border-yellow-200 text-slate-950'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    €{amt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onUpdateSettings({
                      winTarget: Math.max(
                        room.settings.startingMoney + 100,
                        room.settings.winTarget - 250
                      )
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold text-slate-200"
                >
                  -250
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onUpdateSettings({
                      winTarget: Math.min(100000, room.settings.winTarget + 250)
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold text-amber-300"
                >
                  +250
                </button>
              </div>
            )}
          </div>
        </div>

        {startError && (
          <div className="p-2.5 rounded-xl bg-red-950/90 border border-red-500/70 text-sm text-red-200">
            {startError}
          </div>
        )}

        {isHost ? (
          <button
            type="button"
            onClick={handleStart}
            className="pixel-btn w-full py-4 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-sm uppercase tracking-widest text-white"
          >
            ♠ Deal Cards &amp; Start Game ♠
          </button>
        ) : (
          <div className="pixel-panel py-3.5 text-center text-sm font-bold text-amber-300">
            Waiting for the host to start...
          </div>
        )}
      </div>
    </div>
  );
}

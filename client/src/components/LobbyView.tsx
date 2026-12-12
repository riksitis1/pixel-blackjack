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
    <div className="h-[100dvh] w-full flex flex-col items-center bg-[radial-gradient(ellipse_at_top,#162642_0%,#090e1a_75%)] p-3 overflow-y-auto">
      <div className="w-full max-w-[480px] flex flex-col gap-3 pb-4">
        {/* Top Bar */}
        <div className="pixel-panel p-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.play('click');
              onLeave();
            }}
            className="pixel-btn px-2.5 py-1.5 bg-slate-800 font-pixel text-[9px] text-slate-200"
          >
            ← LEAVE
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => copyInvite('code')}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-[#090f1e] border-2 border-gold text-gold font-pixel text-[10px] tracking-widest"
              title="Tap to copy lobby code"
            >
              <span>{room.code}</span>
              <span className="font-retro text-xs text-emerald-300 tracking-normal">
                {copiedMode === 'code' ? 'OK!' : 'CODE'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => copyInvite('link')}
              className="pixel-btn px-2 py-1 bg-emerald-700 text-white font-pixel text-[8px]"
              title="Copy direct join link for friends"
            >
              {copiedMode === 'link' ? 'LINKED!' : 'SHARE'}
            </button>
          </div>

          <div className="flex gap-1">
            <button
              type="button"
              onClick={onToggleMusic}
              className={`pixel-btn px-2 py-1.5 font-pixel text-[9px] ${
                musicOn ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              ♪
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`pixel-btn px-2 py-1.5 font-pixel text-[9px] ${
                sfxOn ? 'bg-teal-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              🔊
            </button>
          </div>
        </div>

        {/* Players List */}
        <div className="pixel-panel-gold p-3.5">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-pixel text-[10px] text-gold">
              TABLE SEATS ({room.players.length}/6)
            </h2>
            <span className="font-retro text-base text-slate-300">
              {isHost ? 'You are Host' : 'Waiting for Host...'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {room.players.map((p) => {
              const isSelf = p.userId === room.selfUserId;
              return (
                <div
                  key={p.userId}
                  className={`p-2 bg-[#0b1326] border-2 flex items-center justify-between gap-1.5 ${
                    isSelf ? 'border-emerald-400' : 'border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerSprite avatar={p.avatar} mood="idle" size={38} />
                    <div className="min-w-0">
                      <div className="font-pixel text-[9px] text-white truncate">
                        {p.username}
                      </div>
                      <div className="font-retro text-sm text-gold flex items-center gap-1">
                        {p.isHost ? '★ HOST' : isSelf ? 'YOU' : 'READY'}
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
                      className="px-1.5 py-1 bg-red-900/90 hover:bg-red-700 border border-red-400 font-pixel text-[8px] text-red-100 shrink-0"
                    >
                      KICK
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Avatar Picker */}
        <div className="pixel-panel p-3.5">
          <div className="font-pixel text-[9px] text-slate-300 mb-2">CHOOSE YOUR CHARACTER</div>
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
                  className={`flex flex-col items-center p-1.5 border-2 transition-colors ${
                    selected
                      ? 'bg-gold/20 border-gold'
                      : 'bg-[#0b1224] border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <PlayerSprite avatar={preset.id} mood={selected ? 'cheer_clap' : 'idle'} size={36} />
                  <span className="font-retro text-xs text-slate-200 mt-0.5 leading-none">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Game Rules / Settings */}
        <div className="pixel-panel p-3.5 space-y-3">
          <div className="font-pixel text-[9px] text-gold">MATCH SETTINGS</div>

          {/* Starting Money */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="font-retro text-lg text-slate-300">Starting Money</span>
              <span className="font-pixel text-[11px] text-emerald-300">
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
                    className={`px-2.5 py-1 border-2 font-retro text-base ${
                      room.settings.startingMoney === amt
                        ? 'bg-emerald-700 border-emerald-300 text-white'
                        : 'bg-[#0b1224] border-slate-700 text-slate-300'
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
                  className="px-2 py-1 bg-slate-800 border-2 border-slate-600 font-pixel text-[9px] text-slate-200"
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
                  className="px-2 py-1 bg-slate-800 border-2 border-slate-600 font-pixel text-[9px] text-emerald-300"
                >
                  +50
                </button>
              </div>
            )}
          </div>

          {/* Win Target */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <span className="font-retro text-lg text-slate-300">Goal to Win</span>
              <span className="font-pixel text-[11px] text-gold">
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
                    className={`px-2.5 py-1 border-2 font-retro text-base ${
                      room.settings.winTarget === amt
                        ? 'bg-amber-600 border-gold text-white'
                        : 'bg-[#0b1224] border-slate-700 text-slate-300'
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
                  className="px-2 py-1 bg-slate-800 border-2 border-slate-600 font-pixel text-[9px] text-slate-200"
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
                  className="px-2 py-1 bg-slate-800 border-2 border-slate-600 font-pixel text-[9px] text-gold"
                >
                  +250
                </button>
              </div>
            )}
          </div>
        </div>

        {startError && (
          <div className="p-2 bg-red-950 border-2 border-red-500 font-retro text-lg text-red-200">
            {startError}
          </div>
        )}

        {isHost ? (
          <button
            type="button"
            onClick={handleStart}
            className="pixel-btn w-full py-4 bg-emerald-600 hover:bg-emerald-500 font-pixel text-xs text-white tracking-wider"
          >
            ♠ START BLACKJACK ♠
          </button>
        ) : (
          <div className="pixel-panel py-3.5 text-center font-pixel text-[10px] text-amber-300">
            WAITING FOR HOST TO DEAL...
          </div>
        )}
      </div>
    </div>
  );
}

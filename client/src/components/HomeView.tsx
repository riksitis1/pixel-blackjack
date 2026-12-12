import { useEffect, useState } from 'react';
import type { AuthUser, LobbySummary } from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { PlayerSprite } from './PixelSprite';

interface HomeViewProps {
  user: AuthUser;
  lobbies: LobbySummary[];
  onRefreshLobbies: () => void;
  onCreateLobby: () => Promise<string | null>;
  onJoinLobby: (code: string) => Promise<string | null>;
  onLogout: () => void;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

export function HomeView({
  user,
  lobbies,
  onRefreshLobbies,
  onCreateLobby,
  onJoinLobby,
  onLogout,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx
}: HomeViewProps) {
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onRefreshLobbies();
    const id = window.setInterval(onRefreshLobbies, 5000);
    return () => clearInterval(id);
  }, [onRefreshLobbies]);

  const handleCreate = async () => {
    soundEngine.play('click');
    setError(null);
    setBusy(true);
    const err = await onCreateLobby();
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async (codeToJoin: string) => {
    soundEngine.play('click');
    setError(null);
    if (!codeToJoin.trim()) {
      setError('Enter a 6-letter lobby code.');
      return;
    }
    setBusy(true);
    const err = await onJoinLobby(codeToJoin.trim().toUpperCase());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col items-center bg-[radial-gradient(ellipse_at_top,#172540_0%,#090e1a_75%)] p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-[460px] flex flex-col gap-3.5 my-auto">
        {/* Player Header */}
        <div className="pixel-panel p-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="bg-[#0a1122] border-2 border-gold/60 p-1">
              <PlayerSprite avatar={user.avatar} mood="idle" size={44} />
            </div>
            <div>
              <div className="font-pixel text-[11px] text-gold">{user.username}</div>
              <div className="font-retro text-base text-emerald-300">Ready to deal</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMusic}
              className={`pixel-btn px-2.5 py-1.5 font-pixel text-[9px] ${
                musicOn ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle Music"
            >
              {musicOn ? '♪ ON' : '♪ OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`pixel-btn px-2.5 py-1.5 font-pixel text-[9px] ${
                sfxOn ? 'bg-teal-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle SFX"
            >
              {sfxOn ? 'SFX' : 'MUTE'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="pixel-btn px-2.5 py-1.5 bg-slate-800 text-red-300 font-pixel text-[9px]"
            >
              OUT
            </button>
          </div>
        </div>

        {/* Create or Join */}
        <div className="pixel-panel-gold p-4 space-y-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleCreate}
            className="pixel-btn w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 font-pixel text-xs text-white"
          >
            + CREATE NEW LOBBY
          </button>

          <div className="flex items-center gap-2 text-slate-400 font-pixel text-[8px]">
            <div className="h-[2px] flex-1 bg-slate-700" />
            OR JOIN FRIEND&apos;S CODE
            <div className="h-[2px] flex-1 bg-slate-700" />
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={6}
              placeholder="ROOM CODE"
              className="flex-1 px-3 py-2.5 bg-[#090f1d] border-2 border-slate-600 focus:border-gold outline-none font-pixel text-xs tracking-widest text-gold uppercase placeholder:text-slate-600"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => handleJoin(joinCode)}
              className="pixel-btn px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-pixel text-[10px]"
            >
              JOIN
            </button>
          </div>

          {error && (
            <div className="p-2 bg-red-950 border-2 border-red-500 font-retro text-lg text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Live Lobbies Browser */}
        <div className="pixel-panel p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-pixel text-[10px] text-slate-200">OPEN TABLES</h2>
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onRefreshLobbies();
              }}
              className="font-retro text-base text-cyan-300 hover:underline"
            >
              ↻ Refresh
            </button>
          </div>

          {lobbies.length === 0 ? (
            <div className="py-5 text-center font-retro text-lg text-slate-400 border-2 border-dashed border-slate-700">
              No active tables yet. Create one &amp; invite your friends!
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {lobbies.map((room) => (
                <div
                  key={room.code}
                  className="flex items-center justify-between gap-2 p-2.5 bg-[#0b1224] border-2 border-slate-700"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-pixel text-[10px] text-gold">{room.code}</span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-retro ${
                          room.phase === 'LOBBY'
                            ? 'bg-emerald-900 text-emerald-300'
                            : 'bg-amber-900 text-amber-200'
                        }`}
                      >
                        {room.phase === 'LOBBY' ? 'WAITING' : 'IN GAME'}
                      </span>
                    </div>
                    <div className="font-retro text-base text-slate-300">
                      Host: {room.hostName} • €{room.startingMoney} → €{room.winTarget}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-retro text-lg text-slate-400">
                      {room.playerCount}/{room.maxPlayers}
                    </span>
                    <button
                      type="button"
                      disabled={busy || room.playerCount >= room.maxPlayers}
                      onClick={() => handleJoin(room.code)}
                      className="pixel-btn px-3 py-1.5 bg-emerald-600 font-pixel text-[9px] text-white"
                    >
                      SIT
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

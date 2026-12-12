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
    <div className="h-[100dvh] w-full flex flex-col items-center casino-bg p-3.5 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-[460px] flex flex-col gap-3.5 my-auto">
        {/* Player Header */}
        <div className="pixel-panel p-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-slate-900 border-2 border-amber-400/60 flex items-center justify-center overflow-hidden">
              <PlayerSprite avatar={user.avatar} mood="idle" size={46} />
            </div>
            <div>
              <div className="font-bold text-base text-amber-200 leading-tight">{user.username}</div>
              <div className="text-xs font-medium text-emerald-400">VIP Lounge Ready</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMusic}
              className={`pixel-btn px-2.5 py-1.5 text-xs font-bold ${
                musicOn ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle Background Music"
            >
              {musicOn ? '♪ On' : '♪ Off'}
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`pixel-btn px-2.5 py-1.5 text-xs font-bold ${
                sfxOn ? 'bg-teal-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle SFX"
            >
              {sfxOn ? '🔊' : '🔇'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="pixel-btn px-2.5 py-1.5 bg-slate-800 text-red-300 text-xs font-bold"
            >
              Out
            </button>
          </div>
        </div>

        {/* Create or Join */}
        <div className="pixel-panel-gold p-4 space-y-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleCreate}
            className="pixel-btn w-full py-3.5 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-sm uppercase tracking-wider text-white"
          >
            + Create Private Table
          </button>

          <div className="flex items-center gap-2.5 text-slate-400 text-[11px] font-bold uppercase tracking-wider">
            <div className="h-[1px] flex-1 bg-slate-700/80" />
            Or Join by Code
            <div className="h-[1px] flex-1 bg-slate-700/80" />
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={6}
              placeholder="ROOM CODE"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-amber-400 outline-none font-bold text-sm tracking-[0.22em] text-amber-300 uppercase placeholder:text-slate-600"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => handleJoin(joinCode)}
              className="pixel-btn px-5 py-2.5 bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-extrabold text-sm uppercase"
            >
              Join
            </button>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-950/90 border border-red-500/70 text-sm text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Live Lobbies Browser */}
        <div className="pixel-panel p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Open Tables
            </h2>
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onRefreshLobbies();
              }}
              className="text-xs font-semibold text-amber-300 hover:underline"
            >
              ↻ Refresh
            </button>
          </div>

          {lobbies.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400 rounded-xl border border-dashed border-slate-700/80">
              No active tables yet. Create one &amp; share the link with your friends!
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {lobbies.map((room) => (
                <div
                  key={room.code}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/80 border border-slate-700/70"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm tracking-widest text-amber-300">
                        {room.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          room.phase === 'LOBBY'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                            : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {room.phase === 'LOBBY' ? 'Waiting' : 'In Game'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Host: <span className="text-slate-200">{room.hostName}</span> • €{room.startingMoney} → €{room.winTarget}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-slate-400">
                      {room.playerCount}/{room.maxPlayers}
                    </span>
                    <button
                      type="button"
                      disabled={busy || room.playerCount >= room.maxPlayers}
                      onClick={() => handleJoin(room.code)}
                      className="pixel-btn px-3.5 py-1.5 bg-gradient-to-b from-emerald-500 to-emerald-700 text-xs font-bold text-white"
                    >
                      Sit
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

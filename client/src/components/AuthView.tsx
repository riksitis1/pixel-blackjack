import { useState } from 'react';
import { AVATAR_PRESETS, type AvatarId } from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { PlayerSprite } from './PixelSprite';

interface AuthViewProps {
  onLogin: (username: string, password: string, avatar: AvatarId) => Promise<string | null>;
}

export function AuthView({ onLogin }: AuthViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('gentleman');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    soundEngine.play('click');
    setError(null);
    setLoading(true);
    const err = await onLogin(username, password, avatar);
    setLoading(false);
    if (err) setError(err);
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col items-center justify-center p-4 casino-bg overflow-y-auto">
      <div className="w-full max-w-[410px] pixel-panel-gold p-6">
        <div className="text-center mb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-2.5 rounded-full bg-emerald-950/90 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold tracking-[0.2em] uppercase">
            ♠ ♥ VIP Casino Lounge ♦ ♣
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 bg-clip-text text-transparent tracking-wide">
            BLACKJACK ROYAL
          </h1>
          <p className="text-sm text-slate-300 mt-1.5">
            No email needed — pick a name &amp; passcode to join the table.
          </p>
        </div>

        {/* Character Preview & Picker */}
        <div className="flex flex-col items-center mb-5">
          <div className="w-24 h-24 rounded-full bg-gradient-to-b from-[#162238] to-[#0a101d] border-2 border-amber-400/60 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(234,179,8,0.18)]">
            <PlayerSprite avatar={avatar} mood="cheer_clap" size={76} />
          </div>
          <div className="grid grid-cols-4 gap-1.5 w-full">
            {AVATAR_PRESETS.map((preset) => {
              const active = preset.id === avatar;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.play('click');
                    setAvatar(preset.id);
                  }}
                  className={`py-1.5 px-1 rounded-lg border text-xs font-semibold transition-all ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm'
                      : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Player Name
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={16}
              placeholder="e.g. Riko"
              required
              autoComplete="username"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-amber-400 outline-none text-base text-white placeholder:text-slate-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Password (Any Passcode)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={64}
              placeholder="Min 3 characters"
              required
              autoComplete="current-password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-amber-400 outline-none text-base text-white placeholder:text-slate-500 transition-colors"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-950/90 border border-red-500/70 text-sm text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="pixel-btn w-full py-3.5 bg-gradient-to-b from-emerald-500 to-emerald-700 text-sm font-extrabold uppercase tracking-wider text-white"
          >
            {loading ? 'Entering Casino...' : 'Enter Casino →'}
          </button>
        </form>
      </div>
    </div>
  );
}

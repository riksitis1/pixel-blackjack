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
    <div className="h-[100dvh] w-full flex flex-col items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,#1a2744_0%,#090e1a_72%)] overflow-y-auto">
      <div className="w-full max-w-[400px] pixel-panel-gold p-5 sm:p-6">
        <div className="text-center mb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-2 bg-emerald-950/90 border-2 border-emerald-500/60 text-emerald-300 font-pixel text-[9px] tracking-wider">
            ♠ ♥ ROYAL PIXEL CASINO ♦ ♣
          </div>
          <h1 className="font-pixel text-lg sm:text-xl text-gold drop-shadow-[0_3px_0_#000] leading-relaxed">
            PIXEL BLACKJACK
          </h1>
          <p className="font-retro text-lg text-slate-300 mt-1">
            No email needed — pick a name &amp; secret passcode to play.
          </p>
        </div>

        {/* Character Preview & Quick Picker */}
        <div className="flex flex-col items-center mb-4">
          <div className="w-20 h-20 rounded-sm bg-[#0b1325] border-2 border-gold/60 flex items-center justify-center mb-3 shadow-inner">
            <PlayerSprite avatar={avatar} mood="cheer_clap" size={64} />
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
                  className={`py-1.5 px-1 border-2 font-retro text-sm leading-tight transition-colors ${
                    active
                      ? 'bg-gold/20 border-gold text-gold-light'
                      : 'bg-[#0d1527] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block font-pixel text-[9px] text-slate-300 mb-1.5">
              PLAYER NAME
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={16}
              placeholder="e.g. Riko"
              required
              autoComplete="username"
              className="w-full px-3 py-2.5 bg-[#090f1d] border-2 border-slate-600 focus:border-gold outline-none font-retro text-xl text-white placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="block font-pixel text-[9px] text-slate-300 mb-1.5">
              PASSWORD (ANY RANDOM PASSCODE)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={64}
              placeholder="min 3 characters"
              required
              autoComplete="current-password"
              className="w-full px-3 py-2.5 bg-[#090f1d] border-2 border-slate-600 focus:border-gold outline-none font-retro text-xl text-white placeholder:text-slate-500"
            />
          </div>

          {error && (
            <div className="p-2.5 bg-red-950/90 border-2 border-red-500 font-retro text-lg text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="pixel-btn w-full py-3 bg-emerald-600 hover:bg-emerald-500 font-pixel text-xs text-white tracking-wide"
          >
            {loading ? 'ENTERING CASINO...' : 'ENTER TABLE →'}
          </button>
        </form>
      </div>
    </div>
  );
}

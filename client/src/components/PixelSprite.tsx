import { useEffect, useState } from 'react';
import type { AvatarId, DealerMood, PlayerMood } from '@pixel-blackjack/shared';

interface Palette {
  skin: string;
  skinShade: string;
  hair: string;
  outfit: string;
  outfitAccent: string;
  hat?: string;
  hatTrim?: string;
  accessory?: 'monocle' | 'shades' | 'visor' | 'crown' | 'eyepatch' | 'ears' | 'wizard' | 'headband';
}

const PALETTES: Record<AvatarId, Palette> = {
  gentleman: {
    skin: '#f4c7a1',
    skinShade: '#d9a47e',
    hair: '#3a2618',
    outfit: '#1e293b',
    outfitAccent: '#f5c542',
    hat: '#0f172a',
    hatTrim: '#f5c542',
    accessory: 'monocle'
  },
  diva: {
    skin: '#f6ccb0',
    skinShade: '#d7a180',
    hair: '#4c1d3d',
    outfit: '#be123c',
    outfitAccent: '#fde047',
    hat: '#9f1239',
    hatTrim: '#fda4af',
    accessory: 'shades'
  },
  cyber: {
    skin: '#ecc2a0',
    skinShade: '#c99b78',
    hair: '#1e1b4b',
    outfit: '#0f172a',
    outfitAccent: '#22d3ee',
    accessory: 'visor'
  },
  royal: {
    skin: '#f2c6a0',
    skinShade: '#cf9e77',
    hair: '#6b3e26',
    outfit: '#6b21a8',
    outfitAccent: '#facc15',
    accessory: 'crown'
  },
  pirate: {
    skin: '#e0ad84',
    skinShade: '#bc865c',
    hair: '#271c19',
    outfit: '#991b1b',
    outfitAccent: '#fbbf24',
    hat: '#18181b',
    hatTrim: '#ef4444',
    accessory: 'eyepatch'
  },
  cat: {
    skin: '#fb923c',
    skinShade: '#ea580c',
    hair: '#c2410c',
    outfit: '#dc2626',
    outfitAccent: '#facc15',
    accessory: 'ears'
  },
  wizard: {
    skin: '#f3cba8',
    skinShade: '#d2a480',
    hair: '#e2e8f0',
    outfit: '#1d4ed8',
    outfitAccent: '#fde047',
    hat: '#1e3a8a',
    hatTrim: '#facc15',
    accessory: 'wizard'
  },
  ninja: {
    skin: '#ecc4a0',
    skinShade: '#c99c75',
    hair: '#0f172a',
    outfit: '#111827',
    outfitAccent: '#10b981',
    accessory: 'headband'
  }
};

function useAnimFrame(active: boolean, intervalMs = 260): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) {
      setFrame(0);
      return;
    }
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % 4);
    }, intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return frame;
}

export interface PlayerSpriteProps {
  avatar: AvatarId;
  mood: PlayerMood;
  size?: number;
  className?: string;
}

export function PlayerSprite({ avatar, mood, size = 54, className = '' }: PlayerSpriteProps) {
  const pal = PALETTES[avatar] ?? PALETTES.gentleman;
  const fastAnim =
    mood === 'cheer_clap' ||
    mood === 'cheer_jump' ||
    mood === 'loss_heavy' ||
    mood === 'loss_medium' ||
    mood === 'thinking';
  const frame = useAnimFrame(true, fastAnim ? 220 : 900);
  const blink = mood === 'idle' && frame === 3;
  const alt = frame % 2 === 1;

  const wrapperAnim =
    mood === 'cheer_jump'
      ? 'anim-cheer-jump'
      : mood === 'cheer_clap'
        ? 'anim-cheer-clap'
        : mood === 'loss_heavy'
          ? 'anim-loss-heavy'
          : mood === 'loss_medium'
            ? 'anim-loss-medium'
            : mood === 'loss_small'
              ? 'anim-loss-small'
              : mood === 'spectating'
                ? 'opacity-65 grayscale-[0.35]'
                : 'anim-breathe';

  const isCheering = mood === 'cheer_clap' || mood === 'cheer_jump';
  const isSad =
    mood === 'loss_small' ||
    mood === 'loss_medium' ||
    mood === 'loss_heavy' ||
    mood === 'spectating';

  return (
    <div
      className={`relative inline-flex items-center justify-center ${wrapperAnim} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 20 20"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="pixel-crisp overflow-visible"
      >
        {/* Soft pixel ground shadow */}
        <rect x="4" y="18" width="12" height="2" fill="rgba(0,0,0,0.45)" />

        {/* Torso / Outfit */}
        <rect x="5" y="12" width="10" height="6" fill={pal.outfit} />
        <rect x="6" y="12" width="8" height="1" fill={pal.outfitAccent} />
        <rect x="9" y="13" width="2" height="4" fill={pal.outfitAccent} />

        {/* Arms — animated per mood */}
        {mood === 'cheer_jump' ? (
          <>
            <rect x="3" y={alt ? 7 : 8} width="2" height="5" fill={pal.outfit} />
            <rect x="3" y={alt ? 6 : 7} width="2" height="2" fill={pal.skin} />
            <rect x="15" y={alt ? 7 : 8} width="2" height="5" fill={pal.outfit} />
            <rect x="15" y={alt ? 6 : 7} width="2" height="2" fill={pal.skin} />
          </>
        ) : mood === 'cheer_clap' ? (
          <>
            <rect x="4" y="12" width="3" height="3" fill={pal.outfit} />
            <rect x="13" y="12" width="3" height="3" fill={pal.outfit} />
            {/* Clapping hands move together and apart */}
            <rect x={alt ? 8 : 6} y="13" width="2" height="2" fill={pal.skin} />
            <rect x={alt ? 10 : 12} y="13" width="2" height="2" fill={pal.skin} />
          </>
        ) : mood === 'loss_medium' ? (
          <>
            {/* Facepalm / hands up to forehead */}
            <rect x="4" y="9" width="2" height="5" fill={pal.outfit} />
            <rect x="6" y="9" width="2" height="2" fill={pal.skin} />
            <rect x="14" y="9" width="2" height="5" fill={pal.outfit} />
            <rect x="12" y="9" width="2" height="2" fill={pal.skin} />
          </>
        ) : mood === 'betting' ? (
          <>
            <rect x="3" y="13" width="2" height="4" fill={pal.outfit} />
            <rect x="15" y="12" width="3" height="3" fill={pal.outfit} />
            <rect x="17" y="11" width="2" height="2" fill="#f5c542" />
          </>
        ) : (
          <>
            <rect x="3" y="13" width="2" height="4" fill={pal.outfit} />
            <rect x="3" y="16" width="2" height="1" fill={pal.skin} />
            <rect x="15" y="13" width="2" height="4" fill={pal.outfit} />
            <rect x="15" y="16" width="2" height="1" fill={pal.skin} />
          </>
        )}

        {/* Head */}
        <rect x="6" y="5" width="8" height="7" fill={pal.skin} />
        <rect x="6" y="11" width="8" height="1" fill={pal.skinShade} />

        {/* Hair / Headgear */}
        {pal.accessory === 'ears' ? (
          <>
            <rect x="5" y="3" width="3" height="3" fill={pal.skin} />
            <rect x="6" y="4" width="1" height="1" fill="#fca5a5" />
            <rect x="12" y="3" width="3" height="3" fill={pal.skin} />
            <rect x="13" y="4" width="1" height="1" fill="#fca5a5" />
            {/* Whiskers */}
            <rect x="4" y="9" width="2" height="1" fill="#fff7ed" />
            <rect x="14" y="9" width="2" height="1" fill="#fff7ed" />
          </>
        ) : pal.accessory === 'wizard' ? (
          <>
            <rect x="4" y="4" width="12" height="2" fill={pal.hat} />
            <rect x="6" y="2" width="8" height="2" fill={pal.hat} />
            <rect x="8" y="0" width="4" height="2" fill={pal.hat} />
            <rect x="9" y="2" width="2" height="1" fill={pal.hatTrim} />
            {/* Wizard beard */}
            <rect x="7" y="11" width="6" height="2" fill="#e2e8f0" />
            <rect x="8" y="13" width="4" height="1" fill="#cbd5e1" />
          </>
        ) : pal.accessory === 'crown' ? (
          <>
            <rect x="6" y="4" width="8" height="2" fill={pal.hair} />
            <rect x="6" y="2" width="8" height="2" fill="#facc15" />
            <rect x="6" y="1" width="2" height="1" fill="#facc15" />
            <rect x="9" y="1" width="2" height="1" fill="#facc15" />
            <rect x="12" y="1" width="2" height="1" fill="#facc15" />
            <rect x="9" y="3" width="2" height="1" fill="#ef4444" />
          </>
        ) : pal.accessory === 'headband' ? (
          <>
            <rect x="6" y="4" width="8" height="2" fill={pal.hair} />
            <rect x="5" y="5" width="10" height="1" fill={pal.outfitAccent} />
            <rect x="6" y="9" width="8" height="3" fill="#1e293b" />
          </>
        ) : pal.hat ? (
          <>
            <rect x="4" y="4" width="12" height="2" fill={pal.hat} />
            <rect x="6" y="1" width="8" height="3" fill={pal.hat} />
            <rect x="6" y="3" width="8" height="1" fill={pal.hatTrim} />
          </>
        ) : (
          <>
            <rect x="5" y="4" width="10" height="2" fill={pal.hair} />
            <rect x="6" y="3" width="8" height="1" fill={pal.hair} />
          </>
        )}

        {/* Eyes & Accessories */}
        {mood === 'loss_heavy' ? (
          <>
            {/* Dizzy X eyes */}
            <rect x="7" y="7" width="1" height="1" fill="#0f172a" />
            <rect x="8" y="8" width="1" height="1" fill="#0f172a" />
            <rect x="8" y="7" width="1" height="1" fill="#0f172a" />
            <rect x="7" y="8" width="1" height="1" fill="#0f172a" />

            <rect x="11" y="7" width="1" height="1" fill="#0f172a" />
            <rect x="12" y="8" width="1" height="1" fill="#0f172a" />
            <rect x="12" y="7" width="1" height="1" fill="#0f172a" />
            <rect x="11" y="8" width="1" height="1" fill="#0f172a" />
          </>
        ) : pal.accessory === 'visor' ? (
          <>
            <rect x="6" y="7" width="8" height="2" fill="#0891b2" />
            <rect x={alt ? 7 : 9} y="7" width="3" height="1" fill="#a5f3fc" />
          </>
        ) : pal.accessory === 'shades' ? (
          <>
            <rect x="6" y="7" width="3" height="2" fill="#0f172a" />
            <rect x="11" y="7" width="3" height="2" fill="#0f172a" />
            <rect x="9" y="7" width="2" height="1" fill="#f5c542" />
          </>
        ) : isCheering ? (
          <>
            {/* Happy ^ ^ eyes */}
            <rect x="7" y="7" width="2" height="1" fill="#0f172a" />
            <rect x="11" y="7" width="2" height="1" fill="#0f172a" />
            <rect x="6" y="9" width="1" height="1" fill="#fb7185" />
            <rect x="13" y="9" width="1" height="1" fill="#fb7185" />
          </>
        ) : blink ? (
          <>
            <rect x="7" y="8" width="2" height="1" fill="#0f172a" />
            <rect x="11" y="8" width="2" height="1" fill="#0f172a" />
          </>
        ) : (
          <>
            <rect x="7" y="7" width="2" height="2" fill="#0f172a" />
            <rect x="7" y="7" width="1" height="1" fill="#ffffff" />
            {pal.accessory === 'eyepatch' ? (
              <>
                <rect x="11" y="7" width="2" height="2" fill="#18181b" />
                <rect x="13" y="6" width="1" height="1" fill="#18181b" />
              </>
            ) : (
              <>
                <rect x="11" y="7" width="2" height="2" fill="#0f172a" />
                <rect x="11" y="7" width="1" height="1" fill="#ffffff" />
              </>
            )}
            {pal.accessory === 'monocle' && (
              <rect x="11" y="9" width="2" height="1" fill="#f5c542" />
            )}
          </>
        )}

        {/* Mouth */}
        {pal.accessory !== 'headband' &&
          (isCheering ? (
            <rect x="8" y="10" width="4" height="1" fill="#7f1d1d" />
          ) : isSad ? (
            <>
              <rect x="8" y="10" width="4" height="1" fill="#7c2d12" />
              <rect x="7" y="11" width="1" height="1" fill="#7c2d12" />
              <rect x="12" y="11" width="1" height="1" fill="#7c2d12" />
            </>
          ) : (
            <rect x="9" y="10" width="2" height="1" fill="#7c2d12" />
          ))}

        {/* Mood FX overlays */}
        {isCheering && (
          <>
            <rect x={alt ? 1 : 2} y={alt ? 2 : 4} width="2" height="2" fill="#facc15" />
            <rect x={alt ? 17 : 16} y={alt ? 3 : 1} width="2" height="2" fill="#4ade80" />
            <rect x="9" y={alt ? -2 : -1} width="2" height="2" fill="#fde047" />
          </>
        )}

        {mood === 'loss_small' && (
          <rect x="14" y={alt ? 6 : 7} width="2" height="3" fill="#38bdf8" />
        )}

        {mood === 'loss_medium' && (
          <>
            <rect x="14" y={alt ? 5 : 6} width="2" height="3" fill="#38bdf8" />
            <rect x="2" y={alt ? 3 : 4} width="3" height="2" fill="#ef4444" />
          </>
        )}

        {mood === 'loss_heavy' && (
          <>
            {/* Dark storm cloud + lightning above character */}
            <rect x="5" y="-3" width="10" height="3" fill="#475569" />
            <rect x="7" y="-4" width="6" height="2" fill="#64748b" />
            {alt && <rect x="9" y="0" width="2" height="3" fill="#facc15" />}
          </>
        )}

        {mood === 'thinking' && (
          <>
            <rect x="15" y="1" width="1" height="1" fill="#f5c542" />
            <rect x="17" y="1" width="1" height="1" fill={alt ? '#f5c542' : '#fef08a'} />
            <rect x="19" y="1" width="1" height="1" fill={alt ? '#fef08a' : '#f5c542'} />
          </>
        )}
      </svg>
    </div>
  );
}

export function DealerSprite({ mood, size = 64 }: { mood: DealerMood; size?: number }) {
  const frame = useAnimFrame(true, mood === 'dealing' || mood === 'bust' ? 220 : 850);
  const alt = frame % 2 === 1;
  const blink = mood === 'idle' && frame === 3;

  const animClass =
    mood === 'dealing'
      ? 'anim-dealer-deal'
      : mood === 'bust'
        ? 'anim-dealer-bust'
        : mood === 'sweating'
          ? 'anim-loss-small'
          : 'anim-breathe';

  return (
    <div
      className={`relative inline-flex items-center justify-center ${animClass}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 22 20"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="pixel-crisp overflow-visible"
      >
        {/* Tuxedo Vest & White Shirt */}
        <rect x="5" y="12" width="12" height="7" fill="#0f172a" />
        <rect x="8" y="12" width="6" height="6" fill="#f8fafc" />
        <rect x="9" y="13" width="4" height="2" fill="#dc2626" />
        <rect x="10" y="13" width="2" height="2" fill="#991b1b" />

        {/* Gloved Arms */}
        {mood === 'dealing' ? (
          <>
            <rect x="3" y="13" width="2" height="4" fill="#0f172a" />
            <rect x="3" y="16" width="2" height="2" fill="#f8fafc" />
            <rect x="17" y={alt ? 11 : 13} width="3" height="3" fill="#0f172a" />
            <rect x="19" y={alt ? 11 : 13} width="2" height="2" fill="#f8fafc" />
            {/* Flying pixel card */}
            <rect x={alt ? 18 : 20} y={alt ? 14 : 16} width="3" height="4" fill="#fef08a" />
          </>
        ) : (
          <>
            <rect x="3" y="13" width="2" height="4" fill="#0f172a" />
            <rect x="3" y="16" width="2" height="2" fill="#f8fafc" />
            <rect x="17" y="13" width="2" height="4" fill="#0f172a" />
            <rect x="17" y="16" width="2" height="2" fill="#f8fafc" />
          </>
        )}

        {/* Bot Dealer Head (sleek silver-steel casino dealer droid) */}
        <rect x="6" y="4" width="10" height="8" fill="#cbd5e1" />
        <rect x="6" y="11" width="10" height="1" fill="#94a3b8" />
        {/* Antenna */}
        <rect x="10" y="1" width="2" height="2" fill="#64748b" />
        <rect x="10" y="0" width="2" height="1" fill={mood === 'bust' ? '#ef4444' : '#4ade80'} />

        {/* Classic Green Casino Dealer Visor */}
        <rect x="5" y="3" width="12" height="2" fill="#15803d" />
        <rect x="4" y="4" width="14" height="2" fill="#22c55e" />
        <rect x="6" y="4" width="10" height="1" fill="#86efac" />

        {/* Screen Face / Eyes */}
        <rect x="7" y="6" width="8" height="4" fill="#0f172a" />
        {mood === 'bust' ? (
          <>
            <rect x="8" y="7" width="2" height="2" fill="#ef4444" />
            <rect x="12" y="7" width="2" height="2" fill="#ef4444" />
            <rect x="10" y="9" width="2" height="1" fill="#fca5a5" />
            {/* Bust sparks */}
            <rect x={alt ? 2 : 3} y="2" width="2" height="2" fill="#facc15" />
            <rect x={alt ? 18 : 17} y="1" width="2" height="2" fill="#ef4444" />
          </>
        ) : mood === 'smug' ? (
          <>
            <rect x="8" y="7" width="2" height="1" fill="#f5c542" />
            <rect x="12" y="7" width="2" height="1" fill="#f5c542" />
            <rect x="9" y="9" width="4" height="1" fill="#4ade80" />
            <rect x="13" y="8" width="1" height="1" fill="#4ade80" />
          </>
        ) : mood === 'peeking' ? (
          <>
            <rect x="9" y="7" width="2" height="2" fill="#38bdf8" />
            <rect x="13" y="7" width="2" height="2" fill="#38bdf8" />
          </>
        ) : blink ? (
          <>
            <rect x="8" y="8" width="2" height="1" fill="#22d3ee" />
            <rect x="12" y="8" width="2" height="1" fill="#22d3ee" />
          </>
        ) : (
          <>
            <rect x="8" y="7" width="2" height="2" fill="#22d3ee" />
            <rect x="12" y="7" width="2" height="2" fill="#22d3ee" />
            <rect x="9" y="9" width="4" height="1" fill="#38bdf8" />
          </>
        )}

        {mood === 'sweating' && (
          <rect x="16" y={alt ? 6 : 7} width="2" height="3" fill="#38bdf8" />
        )}
      </svg>
    </div>
  );
}

import { useEffect, useState } from 'react';
import type { AvatarId, DealerMood, PlayerMood } from '@pixel-blackjack/shared';

interface CharacterStyle {
  skin: string;
  skinShadow: string;
  hair: string;
  suit: string;
  suitLight: string;
  tie: string;
  accent: string;
  feature: 'tophat' | 'diva' | 'cyber' | 'royal' | 'pirate' | 'cat' | 'wizard' | 'ninja';
}

const STYLES: Record<AvatarId, CharacterStyle> = {
  gentleman: {
    skin: '#f3c6a5',
    skinShadow: '#d9a17c',
    hair: '#2c1e16',
    suit: '#182234',
    suitLight: '#283650',
    tie: '#eab308',
    accent: '#facc15',
    feature: 'tophat'
  },
  diva: {
    skin: '#f5ccb2',
    skinShadow: '#d8a182',
    hair: '#4a1834',
    suit: '#9f1239',
    suitLight: '#be123c',
    tie: '#fde047',
    accent: '#fda4af',
    feature: 'diva'
  },
  cyber: {
    skin: '#ecc2a0',
    skinShadow: '#c99875',
    hair: '#17153b',
    suit: '#0f172a',
    suitLight: '#1e293b',
    tie: '#22d3ee',
    accent: '#06b6d4',
    feature: 'cyber'
  },
  royal: {
    skin: '#f2c7a4',
    skinShadow: '#cf9e79',
    hair: '#5c331e',
    suit: '#581c87',
    suitLight: '#7e22ce',
    tie: '#facc15',
    accent: '#fde047',
    feature: 'royal'
  },
  pirate: {
    skin: '#e2ad84',
    skinShadow: '#bd855b',
    hair: '#241916',
    suit: '#7f1d1d',
    suitLight: '#991b1b',
    tie: '#fbbf24',
    accent: '#ef4444',
    feature: 'pirate'
  },
  cat: {
    skin: '#f59e0b',
    skinShadow: '#d97706',
    hair: '#b45309',
    suit: '#b91c1c',
    suitLight: '#dc2626',
    tie: '#fde047',
    accent: '#fef3c7',
    feature: 'cat'
  },
  wizard: {
    skin: '#f3caa8',
    skinShadow: '#d0a27d',
    hair: '#e2e8f0',
    suit: '#1e3a8a',
    suitLight: '#2563eb',
    tie: '#facc15',
    accent: '#93c5fd',
    feature: 'wizard'
  },
  ninja: {
    skin: '#ecc3a0',
    skinShadow: '#c79a74',
    hair: '#0f172a',
    suit: '#111827',
    suitLight: '#1f2937',
    tie: '#10b981',
    accent: '#34d399',
    feature: 'ninja'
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

export function PlayerSprite({ avatar, mood, size = 56, className = '' }: PlayerSpriteProps) {
  const st = STYLES[avatar] ?? STYLES.gentleman;
  const fastAnim =
    mood === 'cheer_clap' ||
    mood === 'cheer_jump' ||
    mood === 'loss_heavy' ||
    mood === 'loss_medium' ||
    mood === 'thinking';
  const frame = useAnimFrame(true, fastAnim ? 230 : 950);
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
                ? 'opacity-60 saturate-50'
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
      <svg viewBox="0 0 80 80" width={size} height={size} className="overflow-visible drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]">
        {/* Soft floor shadow */}
        <ellipse cx="40" cy="74" rx="22" ry="4.5" fill="rgba(0,0,0,0.42)" />

        {/* Shoulders / Suit Torso */}
        <path
          d="M18 72 C18 55 26 48 40 48 C54 48 62 55 62 72 Z"
          fill={st.suit}
          stroke="rgba(0,0,0,0.35)"
          strokeWidth="1.5"
        />
        {/* Jacket Lapels & Shirt V */}
        <polygon points="33,49 47,49 40,64" fill="#f8fafc" />
        <polygon points="27,50 34,49 40,65 31,61" fill={st.suitLight} />
        <polygon points="53,50 46,49 40,65 49,61" fill={st.suitLight} />
        {/* Tie / Bowtie */}
        <polygon points="38,51 42,51 43,61 40,64 37,61" fill={st.tie} />

        {/* Animated Arms & Hands */}
        {mood === 'cheer_jump' ? (
          <>
            <path
              d={alt ? 'M21 56 Q10 42 13 26' : 'M21 56 Q10 45 15 30'}
              stroke={st.suit}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={alt ? 13 : 15} cy={alt ? 25 : 29} r="4.5" fill={st.skin} />
            <path
              d={alt ? 'M59 56 Q70 42 67 26' : 'M59 56 Q70 45 65 30'}
              stroke={st.suit}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={alt ? 67 : 65} cy={alt ? 25 : 29} r="4.5" fill={st.skin} />
          </>
        ) : mood === 'cheer_clap' ? (
          <>
            <path
              d={alt ? 'M22 60 Q30 62 36 57' : 'M22 60 Q28 63 31 58'}
              stroke={st.suit}
              strokeWidth="6.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={alt ? 'M58 60 Q50 62 44 57' : 'M58 60 Q52 63 49 58'}
              stroke={st.suit}
              strokeWidth="6.5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={alt ? 37 : 31} cy="56" r="4.3" fill={st.skin} />
            <circle cx={alt ? 43 : 49} cy="56" r="4.3" fill={st.skin} />
          </>
        ) : mood === 'loss_medium' ? (
          <>
            {/* Facepalm / hands on head */}
            <path d="M21 58 Q16 44 26 35" stroke={st.suit} strokeWidth="6.5" strokeLinecap="round" fill="none" />
            <circle cx="27" cy="34" r="4.2" fill={st.skin} />
            <path d="M59 58 Q64 44 54 35" stroke={st.suit} strokeWidth="6.5" strokeLinecap="round" fill="none" />
            <circle cx="53" cy="34" r="4.2" fill={st.skin} />
          </>
        ) : mood === 'betting' ? (
          <>
            <path d="M59 58 Q68 55 71 47" stroke={st.suit} strokeWidth="6.5" strokeLinecap="round" fill="none" />
            <circle cx="71" cy="46" r="4" fill={st.skin} />
            <circle cx="74" cy="41" r="4" fill="#eab308" stroke="#fef08a" strokeWidth="1.2" />
          </>
        ) : null}

        {/* Neck */}
        <rect x="35" y="42" width="10" height="9" rx="4" fill={st.skinShadow} />

        {/* Ears (or Cat Ears) */}
        {st.feature === 'cat' ? (
          <>
            <polygon points="22,27 25,10 35,20" fill={st.skin} stroke={st.skinShadow} strokeWidth="1.2" />
            <polygon points="25,24 26.5,14 32.5,20" fill="#fda4af" />
            <polygon points="58,27 55,10 45,20" fill={st.skin} stroke={st.skinShadow} strokeWidth="1.2" />
            <polygon points="55,24 53.5,14 47.5,20" fill="#fda4af" />
          </>
        ) : (
          <>
            <circle cx="22.5" cy="32" r="4" fill={st.skinShadow} />
            <circle cx="57.5" cy="32" r="4" fill={st.skinShadow} />
          </>
        )}

        {/* Smooth Rounded Head */}
        <rect
          x="23"
          y="15"
          width="34"
          height="32"
          rx="15"
          fill={st.skin}
          stroke="rgba(0,0,0,0.22)"
          strokeWidth="1.2"
        />
        {/* Subtle Cheek Warmth */}
        <ellipse cx="29" cy="36" rx="3.4" ry="2" fill="rgba(244,63,94,0.22)" />
        <ellipse cx="51" cy="36" rx="3.4" ry="2" fill="rgba(244,63,94,0.22)" />

        {/* Hair / Headgear per Character */}
        {st.feature === 'tophat' && (
          <>
            <path d="M23 23 C25 14 55 14 57 23 Z" fill={st.hair} />
            <ellipse cx="40" cy="18" rx="22" ry="4" fill="#0f172a" />
            <rect x="26" y="3" width="28" height="15" rx="3" fill="#0f172a" />
            <rect x="26" y="13" width="28" height="3.5" fill="#eab308" />
          </>
        )}
        {st.feature === 'diva' && (
          <>
            <path d="M21 30 C19 12 61 12 59 30 C56 20 24 20 21 30 Z" fill={st.hair} />
            <ellipse cx="43" cy="15" rx="17" ry="6" fill="#be123c" transform="rotate(-10 43 15)" />
            <circle cx="54" cy="12" r="3" fill="#fde047" />
          </>
        )}
        {st.feature === 'cyber' && (
          <path d="M22 25 C22 10 58 10 58 25 C50 18 30 18 22 25 Z" fill={st.hair} />
        )}
        {st.feature === 'royal' && (
          <>
            <path d="M22 25 C23 13 57 13 58 25 C50 18 30 18 22 25 Z" fill={st.hair} />
            <polygon
              points="26,17 28,6 35,12 40,4 45,12 52,6 54,17"
              fill="#facc15"
              stroke="#a16207"
              strokeWidth="1.2"
            />
            <circle cx="40" cy="12" r="2.2" fill="#dc2626" />
          </>
        )}
        {st.feature === 'pirate' && (
          <>
            <path d="M22 23 C22 10 58 10 58 23 Z" fill="#991b1b" />
            <rect x="22" y="19" width="36" height="4" rx="2" fill="#18181b" />
            <circle cx="40" cy="14" r="3.5" fill="#f8fafc" />
          </>
        )}
        {st.feature === 'cat' && (
          <>
            <line x1="17" y1="34" x2="25" y2="35" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="17" y1="38" x2="25" y2="38" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="55" y1="35" x2="63" y2="34" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="55" y1="38" x2="63" y2="38" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
          </>
        )}
        {st.feature === 'wizard' && (
          <>
            <ellipse cx="40" cy="18" rx="23" ry="4.5" fill="#1e3a8a" />
            <polygon points="24,18 40,0 56,18" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="1.2" />
            <circle cx="40" cy="11" r="2.3" fill="#facc15" />
            {/* Flowing Beard */}
            <path d="M27 39 Q40 56 53 39 Q46 44 40 44 Q34 44 27 39 Z" fill="#e2e8f0" />
          </>
        )}
        {st.feature === 'ninja' && (
          <>
            <path d="M22 25 C22 11 58 11 58 25 Z" fill="#0f172a" />
            <rect x="22" y="20" width="36" height="4.5" rx="2" fill="#10b981" />
            <path d="M23 34 C23 47 57 47 57 34 Z" fill="#111827" />
          </>
        )}

        {/* Eyes & Facial Accessories */}
        {mood === 'loss_heavy' ? (
          <>
            <path d="M29 29 L35 35 M35 29 L29 35" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M45 29 L51 35 M51 29 L45 35" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : st.feature === 'cyber' ? (
          <>
            <rect x="25" y="27" width="30" height="8" rx="4" fill="#083344" stroke="#22d3ee" strokeWidth="1.5" />
            <rect x={alt ? 29 : 36} y="29.5" width="12" height="3" rx="1.5" fill="#67e8f9" />
          </>
        ) : st.feature === 'diva' ? (
          <>
            <rect x="25" y="27" width="13" height="8" rx="3.5" fill="#0f172a" stroke="#eab308" strokeWidth="1.2" />
            <rect x="42" y="27" width="13" height="8" rx="3.5" fill="#0f172a" stroke="#eab308" strokeWidth="1.2" />
            <line x1="38" y1="30" x2="42" y2="30" stroke="#eab308" strokeWidth="1.5" />
          </>
        ) : isCheering ? (
          <>
            <path d="M28 32 Q32 27 36 32" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M44 32 Q48 27 52 32" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        ) : blink ? (
          <>
            <line x1="29" y1="31" x2="35" y2="31" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="45" y1="31" x2="51" y2="31" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="32" cy="31" r="3" fill="#0f172a" />
            <circle cx="33" cy="30" r="1.1" fill="#ffffff" />
            {st.feature === 'pirate' ? (
              <>
                <circle cx="48" cy="31" r="4.5" fill="#18181b" />
                <line x1="48" y1="27" x2="57" y2="22" stroke="#18181b" strokeWidth="1.6" />
              </>
            ) : (
              <>
                <circle cx="48" cy="31" r="3" fill="#0f172a" />
                <circle cx="49" cy="30" r="1.1" fill="#ffffff" />
              </>
            )}
            {st.feature === 'tophat' && (
              <circle cx="48" cy="31" r="5" fill="rgba(254,240,138,0.14)" stroke="#eab308" strokeWidth="1.3" />
            )}
          </>
        )}

        {/* Mouth */}
        {st.feature !== 'ninja' &&
          (isCheering ? (
            <path d="M33 38 Q40 45 47 38 Z" fill="#991b1b" />
          ) : isSad ? (
            <path d="M34 42 Q40 37 46 42" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M35 39 Q40 42.5 45 39" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" fill="none" />
          ))}

        {/* Expressive Mood Effects */}
        {isCheering && (
          <>
            <circle cx={alt ? 11 : 14} cy={alt ? 14 : 18} r="2.8" fill="#facc15" />
            <circle cx={alt ? 69 : 66} cy={alt ? 16 : 11} r="2.8" fill="#4ade80" />
            <circle cx="40" cy={alt ? -2 : 1} r="2.5" fill="#fde047" />
          </>
        )}

        {(mood === 'loss_small' || mood === 'loss_medium') && (
          <path
            d={alt ? 'M60 22 Q63 27 60 30 Q57 27 60 22 Z' : 'M60 25 Q63 30 60 33 Q57 30 60 25 Z'}
            fill="#38bdf8"
          />
        )}

        {mood === 'loss_heavy' && (
          <>
            <ellipse cx="40" cy="4" rx="14" ry="5.5" fill="#475569" />
            <circle cx="32" cy="4" r="5" fill="#64748b" />
            <circle cx="48" cy="4" r="5" fill="#64748b" />
            {alt && <polygon points="39,9 43,9 38,17 42,17 36,24" fill="#facc15" />}
          </>
        )}

        {mood === 'thinking' && (
          <g>
            <circle cx="63" cy="14" r="2.2" fill="#facc15" opacity={alt ? 0.5 : 1} />
            <circle cx="69" cy="14" r="2.2" fill="#facc15" opacity={alt ? 1 : 0.6} />
            <circle cx="75" cy="14" r="2.2" fill="#facc15" opacity={alt ? 0.6 : 1} />
          </g>
        )}
      </svg>
    </div>
  );
}

/** Realistic Tuxedo Casino Croupier Dealer */
export function DealerSprite({ mood, size = 66 }: { mood: DealerMood; size?: number }) {
  const frame = useAnimFrame(true, mood === 'dealing' || mood === 'bust' ? 230 : 900);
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
      <svg viewBox="0 0 84 80" width={size} height={size} className="overflow-visible drop-shadow-[0_5px_10px_rgba(0,0,0,0.55)]">
        {/* Tuxedo Shoulders & Waistcoat */}
        <path
          d="M16 74 C16 54 26 48 42 48 C58 48 68 54 68 74 Z"
          fill="#0f172a"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.2"
        />
        <polygon points="33,49 51,49 42,68" fill="#ffffff" />
        <polygon points="27,50 35,49 42,69 32,65" fill="#1e293b" />
        <polygon points="57,50 49,49 42,69 52,65" fill="#1e293b" />
        {/* Silk Crimson Bowtie */}
        <polygon points="35,51 42,54 35,57" fill="#dc2626" />
        <polygon points="49,51 42,54 49,57" fill="#dc2626" />
        <circle cx="42" cy="54" r="2.3" fill="#991b1b" />

        {/* Dealing Gloved Hand + Sliding Card */}
        {mood === 'dealing' && (
          <>
            <path
              d={alt ? 'M64 58 Q74 56 76 48' : 'M64 58 Q74 60 77 54'}
              stroke="#0f172a"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx={alt ? 76 : 77} cy={alt ? 47 : 53} r="4.2" fill="#f8fafc" />
            <rect
              x={alt ? 71 : 74}
              y={alt ? 52 : 56}
              width="10"
              height="14"
              rx="2"
              fill="#ffffff"
              stroke="#b91c1c"
              strokeWidth="1.4"
              transform={alt ? 'rotate(-14 76 58)' : 'rotate(8 79 62)'}
            />
          </>
        )}

        {/* Neck & Head */}
        <rect x="37" y="42" width="10" height="9" rx="4" fill="#d49b76" />
        <circle cx="24" cy="31" r="4" fill="#d49b76" />
        <circle cx="60" cy="31" r="4" fill="#d49b76" />
        <rect
          x="25"
          y="14"
          width="34"
          height="32"
          rx="15"
          fill="#f2c4a2"
          stroke="rgba(0,0,0,0.2)"
          strokeWidth="1.2"
        />

        {/* Slicked-Back Croupier Hair + Classic Translucent Green Dealer Visor */}
        <path d="M24 24 C24 10 60 10 60 24 C52 17 32 17 24 24 Z" fill="#1e293b" />
        <path
          d="M21 21 Q42 14 63 21 Q42 26 21 21 Z"
          fill="rgba(16, 185, 129, 0.85)"
          stroke="#065f46"
          strokeWidth="1.2"
        />
        <path d="M25 20 Q42 16 59 20" stroke="#a7f3d0" strokeWidth="1.2" fill="none" opacity="0.7" />

        {/* Expressive Eyes & Eyebrows */}
        {mood === 'bust' ? (
          <>
            <circle cx="34" cy="30" r="3.8" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
            <circle cx="34" cy="30" r="1.5" fill="#0f172a" />
            <circle cx="50" cy="30" r="3.8" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
            <circle cx="50" cy="30" r="1.5" fill="#0f172a" />
            <ellipse cx="42" cy="40" rx="4" ry="4.5" fill="#7f1d1d" />
            <circle cx={alt ? 15 : 18} cy="12" r="2.8" fill="#facc15" />
            <circle cx={alt ? 69 : 66} cy="10" r="2.8" fill="#ef4444" />
          </>
        ) : mood === 'smug' ? (
          <>
            {/* Slick sunglasses / smug smirk */}
            <rect x="27" y="26" width="13" height="7.5" rx="3" fill="#090d16" stroke="#eab308" strokeWidth="1.2" />
            <rect x="44" y="26" width="13" height="7.5" rx="3" fill="#090d16" stroke="#eab308" strokeWidth="1.2" />
            <line x1="40" y1="29" x2="44" y2="29" stroke="#eab308" strokeWidth="1.4" />
            <path d="M36 39 Q43 43 49 37" stroke="#7c2d12" strokeWidth="2.1" strokeLinecap="round" fill="none" />
          </>
        ) : blink ? (
          <>
            <line x1="31" y1="30" x2="37" y2="30" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="47" y1="30" x2="53" y2="30" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M37 39 Q42 41.5 47 39" stroke="#7c2d12" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <circle cx={mood === 'peeking' ? 36 : 34} cy="30" r="2.9" fill="#0f172a" />
            <circle cx={mood === 'peeking' ? 37 : 35} cy="29" r="1" fill="#ffffff" />
            <circle cx={mood === 'peeking' ? 52 : 50} cy="30" r="2.9" fill="#0f172a" />
            <circle cx={mood === 'peeking' ? 53 : 51} cy="29" r="1" fill="#ffffff" />
            {mood === 'sweating' ? (
              <path d="M37 41 Q42 38 47 41" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" fill="none" />
            ) : (
              <path d="M36 39 Q42 42 48 39" stroke="#7c2d12" strokeWidth="1.9" strokeLinecap="round" fill="none" />
            )}
          </>
        )}

        {mood === 'sweating' && (
          <path
            d={alt ? 'M62 21 Q65 26 62 29 Q59 26 62 21 Z' : 'M62 24 Q65 29 62 32 Q59 29 62 24 Z'}
            fill="#38bdf8"
          />
        )}
      </svg>
    </div>
  );
}

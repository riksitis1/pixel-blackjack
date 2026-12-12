import { useCallback, useEffect, useState } from 'react';
import type {
  AuthUser,
  AvatarId,
  BalanceRequestPopup,
  EmoteEvent,
  EmoteId,
  FloatingEffect,
  LobbySettings,
  LobbySummary,
  PlayerActionType,
  RevealedBalance,
  RoomSnapshot
} from '@pixel-blackjack/shared';
import { soundEngine } from './audio/soundEngine';
import { AuthView } from './components/AuthView';
import { BalancePopup } from './components/BalancePopup';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { TableView } from './components/TableView';
import { socket } from './socket';

const TOKEN_STORAGE_KEY = 'pbj_session_token';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warn';
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [connected, setConnected] = useState(() => socket.connected);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() => {
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? code.trim().toUpperCase().slice(0, 6) : null;
  });
  const [lobbies, setLobbies] = useState<LobbySummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [effects, setEffects] = useState<FloatingEffect[]>([]);
  const [emotes, setEmotes] = useState<Record<string, EmoteEvent>>({});
  const [balanceRequest, setBalanceRequest] = useState<BalanceRequestPopup | null>(null);
  const [revealedBalances, setRevealedBalances] = useState<Record<string, RevealedBalance>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [musicOn, setMusicOn] = useState(() => soundEngine.isMusicEnabled());
  const [sfxOn, setSfxOn] = useState(() => soundEngine.isSfxEnabled());

  const pushToast = useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Unlock Web Audio on first user touch/click anywhere
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Auto-resume saved session & wire Socket.IO listeners
  useEffect(() => {
    const tryResume = () => {
      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!savedToken) {
        setBootstrapping(false);
        return;
      }
      socket.emit('auth:resume', { token: savedToken }, (res) => {
        if (res.ok && res.data) {
          setUser(res.data);
        } else {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setUser(null);
          setRoom(null);
        }
        setBootstrapping(false);
      });
    };

    if (socket.connected) {
      tryResume();
    } else {
      socket.once('connect', tryResume);
    }

    const onReconnect = () => {
      setConnected(true);
      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (savedToken) {
        socket.emit('auth:resume', { token: savedToken }, (res) => {
          if (res.ok && res.data) setUser(res.data);
        });
      }
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onRoomState = (snapshot: RoomSnapshot) => {
      setRoom(snapshot);
    };

    const onKicked = ({ reason }: { reason: string }) => {
      setRoom(null);
      setBalanceRequest(null);
      pushToast(reason, 'warn');
    };

    const onEffect = (fx: FloatingEffect) => {
      setEffects((prev) => [...prev, fx]);
      window.setTimeout(() => {
        setEffects((prev) => prev.filter((item) => item.id !== fx.id));
      }, 2600);
    };

    const onEmote = (em: EmoteEvent) => {
      setEmotes((prev) => ({ ...prev, [em.userId]: em }));
      soundEngine.play('popup');
      window.setTimeout(() => {
        setEmotes((prev) => {
          if (prev[em.userId]?.id !== em.id) return prev;
          const next = { ...prev };
          delete next[em.userId];
          return next;
        });
      }, 2450);
    };

    const onSfx = ({ cue }: { cue: Parameters<typeof soundEngine.play>[0] }) => {
      soundEngine.play(cue);
    };

    const onMoneyRequest = (req: BalanceRequestPopup) => {
      setBalanceRequest(req);
      const ttl = Math.max(500, req.expiresAt - Date.now());
      window.setTimeout(() => {
        setBalanceRequest((cur) => (cur?.requestId === req.requestId ? null : cur));
      }, ttl);
    };

    const onMoneyRevealed = (reveal: RevealedBalance) => {
      setRevealedBalances((prev) => ({ ...prev, [reveal.targetUserId]: reveal }));
      pushToast(`${reveal.targetUsername} showed their balance: €${reveal.balance}`, 'info');
      const ttl = Math.max(500, reveal.expiresAt - Date.now());
      window.setTimeout(() => {
        setRevealedBalances((prev) => {
          if (prev[reveal.targetUserId]?.expiresAt !== reveal.expiresAt) return prev;
          const next = { ...prev };
          delete next[reveal.targetUserId];
          return next;
        });
      }, ttl);
    };

    const onToast = ({ message, tone }: { message: string; tone?: 'info' | 'success' | 'warn' }) => {
      pushToast(message, tone ?? 'info');
    };

    socket.on('connect', onReconnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('room:kicked', onKicked);
    socket.on('room:effect', onEffect);
    socket.on('room:emote', onEmote);
    socket.on('room:sfx', onSfx);
    socket.on('social:money_request', onMoneyRequest);
    socket.on('social:money_revealed', onMoneyRevealed);
    socket.on('social:toast', onToast);

    return () => {
      socket.off('connect', onReconnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('room:kicked', onKicked);
      socket.off('room:effect', onEffect);
      socket.off('room:emote', onEmote);
      socket.off('room:sfx', onSfx);
      socket.off('social:money_request', onMoneyRequest);
      socket.off('social:money_revealed', onMoneyRevealed);
      socket.off('social:toast', onToast);
    };
  }, [pushToast]);

  const toggleMusic = useCallback(() => {
    const next = !musicOn;
    soundEngine.setMusicEnabled(next);
    setMusicOn(next);
  }, [musicOn]);

  const toggleSfx = useCallback(() => {
    const next = !sfxOn;
    soundEngine.setSfxEnabled(next);
    setSfxOn(next);
  }, [sfxOn]);

  const handleLogin = useCallback(
    (username: string, password: string, avatar: AvatarId) =>
      new Promise<string | null>((resolve) => {
        socket.emit('auth:login', { username, password, avatar }, (res) => {
          if (res.ok && res.data) {
            localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
            setUser(res.data);
            resolve(null);
          } else {
            resolve(res.error ?? 'Could not sign in.');
          }
        });
      }),
    []
  );

  const handleLogout = useCallback(() => {
    socket.emit('lobby:leave');
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setRoom(null);
    setUser(null);
    setBalanceRequest(null);
  }, []);

  const refreshLobbies = useCallback(() => {
    socket.emit('lobby:list', (res) => {
      if (res.ok && res.data) setLobbies(res.data);
    });
  }, []);

  const createLobby = useCallback(
    () =>
      new Promise<string | null>((resolve) => {
        socket.emit('lobby:create', {}, (res) => {
          resolve(res.ok ? null : res.error ?? 'Failed to create lobby.');
        });
      }),
    []
  );

  const joinLobby = useCallback(
    (code: string) =>
      new Promise<string | null>((resolve) => {
        socket.emit('lobby:join', { code }, (res) => {
          resolve(res.ok ? null : res.error ?? 'Failed to join lobby.');
        });
      }),
    []
  );

  // Auto-join invited ?room=CODE once authenticated
  useEffect(() => {
    if (!user || room || !pendingInviteCode) return;
    const code = pendingInviteCode;
    setPendingInviteCode(null);
    window.history.replaceState({}, '', window.location.pathname);
    void joinLobby(code).then((err) => {
      if (err) pushToast(err, 'warn');
    });
  }, [user, room, pendingInviteCode, joinLobby, pushToast]);

  const leaveLobby = useCallback(() => {
    socket.emit('lobby:leave', () => {
      setRoom(null);
      setBalanceRequest(null);
      refreshLobbies();
    });
  }, [refreshLobbies]);

  const updateSettings = useCallback((partial: Partial<LobbySettings>) => {
    socket.emit('lobby:update_settings', partial, (res) => {
      if (!res.ok && res.error) pushToast(res.error, 'warn');
    });
  }, [pushToast]);

  const setAvatar = useCallback((avatar: AvatarId) => {
    socket.emit('lobby:set_avatar', { avatar }, (res) => {
      if (res.ok) {
        setUser((prev) => (prev ? { ...prev, avatar } : prev));
      }
    });
  }, []);

  const kickPlayer = useCallback(
    (targetUserId: string) => {
      socket.emit('lobby:kick', { targetUserId }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const startGame = useCallback(
    () =>
      new Promise<string | null>((resolve) => {
        socket.emit('lobby:start', (res) => {
          resolve(res.ok ? null : res.error ?? 'Could not start game.');
        });
      }),
    []
  );

  const returnToLobby = useCallback(() => {
    socket.emit('lobby:return_to_lobby', (res) => {
      if (!res.ok && res.error) pushToast(res.error, 'warn');
    });
  }, [pushToast]);

  const setBet = useCallback(
    (amount: number, roundId: number) => {
      socket.emit('game:set_bet', { amount, roundId }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const lockBet = useCallback(
    (roundId: number) => {
      socket.emit('game:lock_bet', { roundId }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const gameAction = useCallback(
    (action: PlayerActionType, roundId: number, handIndex: number) => {
      socket.emit('game:action', { action, roundId, handIndex }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const decideInsurance = useCallback(
    (take: boolean, roundId: number) => {
      socket.emit('game:insurance', { take, roundId }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const sendEmote = useCallback(
    (emote: EmoteId) => {
      socket.emit('social:emote', { emote }, (res) => {
        if (!res.ok && res.error) pushToast(res.error, 'warn');
      });
    },
    [pushToast]
  );

  const giveMoney = useCallback(
    (targetUserId: string, amount: number) =>
      new Promise<string | null>((resolve) => {
        socket.emit('social:give_money', { targetUserId, amount }, (res) => {
          resolve(res.ok ? null : res.error ?? 'Could not send money.');
        });
      }),
    []
  );

  const askMoney = useCallback(
    (targetUserId: string) =>
      new Promise<string | null>((resolve) => {
        socket.emit('social:ask_money', { targetUserId }, (res) => {
          resolve(res.ok ? null : res.error ?? 'Could not send request.');
        });
      }),
    []
  );

  const respondMoney = useCallback((requestId: string, allow: boolean) => {
    setBalanceRequest(null);
    socket.emit('social:respond_money', { requestId, allow });
  }, []);

  if (bootstrapping) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center casino-bg font-display text-lg font-bold tracking-widest text-amber-300">
        SHUFFLING DECK...
      </div>
    );
  }

  return (
    <>
      {!connected && !bootstrapping && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1 rounded-full bg-amber-950/95 border border-amber-400/70 text-xs font-bold text-amber-200 shadow-lg backdrop-blur-md">
          Reconnecting...
        </div>
      )}

      {!user ? (
        <AuthView onLogin={handleLogin} />
      ) : !room ? (
        <HomeView
          user={user}
          lobbies={lobbies}
          onRefreshLobbies={refreshLobbies}
          onCreateLobby={createLobby}
          onJoinLobby={joinLobby}
          onLogout={handleLogout}
          musicOn={musicOn}
          sfxOn={sfxOn}
          onToggleMusic={toggleMusic}
          onToggleSfx={toggleSfx}
        />
      ) : room.phase === 'LOBBY' ? (
        <LobbyView
          room={room}
          onUpdateSettings={updateSettings}
          onSetAvatar={setAvatar}
          onKick={kickPlayer}
          onStart={startGame}
          onLeave={leaveLobby}
          musicOn={musicOn}
          sfxOn={sfxOn}
          onToggleMusic={toggleMusic}
          onToggleSfx={toggleSfx}
        />
      ) : (
        <TableView
          room={room}
          effects={effects}
          emotes={emotes}
          revealedBalances={revealedBalances}
          musicOn={musicOn}
          sfxOn={sfxOn}
          onToggleMusic={toggleMusic}
          onToggleSfx={toggleSfx}
          onLeave={leaveLobby}
          onSetBet={setBet}
          onLockBet={lockBet}
          onAction={gameAction}
          onInsurance={decideInsurance}
          onSendEmote={sendEmote}
          onGiveMoney={giveMoney}
          onAskMoney={askMoney}
          onKick={kickPlayer}
          onReturnToLobby={returnToLobby}
        />
      )}

      {/* Incoming Rate-Limited "Show Money?" Popup */}
      {balanceRequest && room && (
        <BalancePopup
          request={balanceRequest}
          selfBalance={room.selfBalance}
          onRespond={respondMoney}
        />
      )}

      {/* Non-intrusive Glass Toast Stack */}
      <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5 w-[90%] max-w-[380px]">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2 rounded-full border text-xs font-bold shadow-xl backdrop-blur-md text-center ${
              t.tone === 'warn'
                ? 'bg-red-950/90 border-red-400/70 text-red-100'
                : t.tone === 'success'
                  ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                  : 'bg-slate-900/90 border-amber-400/60 text-amber-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}

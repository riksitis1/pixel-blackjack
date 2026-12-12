import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@pixel-blackjack/shared';
import { AuthStore } from './auth.js';
import { LobbyManager } from './lobby/manager.js';
import { SlidingWindowLimiter } from './rateLimit.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'pixel-blackjack', uptimeSec: Math.round(process.uptime()) });
});

// Serve built React client in production (single Render Web Service)
const clientDist = resolve(__dirname, '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path === '/health') {
      return next();
    }
    res.sendFile(resolve(clientDist, 'index.html'));
  });
}

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingInterval: 15_000,
  pingTimeout: 20_000
});

const authStore = new AuthStore();
const lobbyManager = new LobbyManager(io, authStore);
const authLimiter = new SlidingWindowLimiter();

io.on('connection', (socket) => {
  const clientIp =
    (socket.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    socket.handshake.address ||
    socket.id;

  socket.on('auth:login', (payload, ack) => {
    const rate = authLimiter.consume(`login:${clientIp}`, 12, 60_000);
    if (!rate.allowed) {
      ack({ ok: false, error: `Too many login attempts. Retry in ${Math.ceil(rate.retryAfterMs / 1000)}s.` });
      return;
    }
    const res = authStore.loginOrRegister(
      payload?.username ?? '',
      payload?.password ?? '',
      payload?.avatar
    );
    if (res.ok && res.data) {
      lobbyManager.bindSocketUser(socket, res.data.userId);
    }
    ack(res);
  });

  socket.on('auth:resume', (payload, ack) => {
    const res = authStore.resume(payload?.token ?? '');
    if (res.ok && res.data) {
      lobbyManager.bindSocketUser(socket, res.data.userId);
    }
    ack(res);
  });

  socket.on('lobby:list', (ack) => {
    ack({ ok: true, data: lobbyManager.listLobbies() });
  });

  socket.on('lobby:create', (payload, ack) => {
    ack(lobbyManager.createLobby(socket, payload?.settings));
  });

  socket.on('lobby:join', (payload, ack) => {
    ack(lobbyManager.joinLobby(socket, payload?.code ?? ''));
  });

  socket.on('lobby:leave', (ack) => {
    const res = lobbyManager.leaveLobby(socket);
    ack?.(res);
  });

  socket.on('lobby:update_settings', (payload, ack) => {
    const res = lobbyManager.updateSettings(socket, payload ?? {});
    ack?.(res);
  });

  socket.on('lobby:set_avatar', (payload, ack) => {
    const res = lobbyManager.setAvatar(socket, payload?.avatar);
    ack?.(res);
  });

  socket.on('lobby:kick', (payload, ack) => {
    const res = lobbyManager.kickPlayer(socket, payload?.targetUserId ?? '');
    ack?.(res);
  });

  socket.on('lobby:start', (ack) => {
    const res = lobbyManager.startGame(socket);
    ack?.(res);
  });

  socket.on('lobby:return_to_lobby', (ack) => {
    const res = lobbyManager.returnToLobby(socket);
    ack?.(res);
  });

  socket.on('game:set_bet', (payload, ack) => {
    const res = lobbyManager.setBet(socket, payload?.amount, payload?.roundId);
    ack?.(res);
  });

  socket.on('game:lock_bet', (payload, ack) => {
    const res = lobbyManager.lockBet(socket, payload?.roundId);
    ack?.(res);
  });

  socket.on('game:action', (payload, ack) => {
    const res = lobbyManager.playerAction(
      socket,
      payload?.action,
      payload?.roundId,
      payload?.handIndex
    );
    ack?.(res);
  });

  socket.on('game:insurance', (payload, ack) => {
    const res = lobbyManager.decideInsurance(
      socket,
      Boolean(payload?.take),
      payload?.roundId
    );
    ack?.(res);
  });

  socket.on('social:emote', (payload, ack) => {
    const res = lobbyManager.sendEmote(socket, payload?.emote);
    ack?.(res);
  });

  socket.on('social:give_money', (payload, ack) => {
    const res = lobbyManager.giveMoney(socket, payload?.targetUserId ?? '', payload?.amount);
    ack?.(res);
  });

  socket.on('social:ask_money', (payload, ack) => {
    const res = lobbyManager.askMoney(socket, payload?.targetUserId ?? '');
    ack?.(res);
  });

  socket.on('social:respond_money', (payload, ack) => {
    const res = lobbyManager.respondMoney(
      socket,
      payload?.requestId ?? '',
      Boolean(payload?.allow)
    );
    ack?.(res);
  });

  socket.on('disconnect', () => {
    lobbyManager.handleDisconnect(socket.id);
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Pixel Blackjack server listening on http://0.0.0.0:${PORT}`);
});

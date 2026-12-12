import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@pixel-blackjack/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const socket: TypedClientSocket = io(window.location.origin, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 4000
});

import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { GameEvents, GameState, Tile, PlayMovePayload, ChatPayload } from '@game/types';

interface TemporaryPlacement {
  x: number;
  y: number;
  tileId: string;
  char: string;
  score: number;
}

interface SpectatorOffer {
  roomId: string;
  message: string;
  playerCount: number;
}

interface GameStore {
  socket: Socket | null;
  roomId: string | null;
  username: string | null;
  sessionId: string | null;
  state: GameState | null;
  placements: TemporaryPlacement[];
  chatMessages: { sender: string; message: string }[];
  error: string | null;
  isSpectator: boolean;
  spectatorOffer: SpectatorOffer | null;

  connectSocket: (username: string, roomId: string, isOffline?: boolean) => void;
  disconnectSocket: () => void;
  leaveRoom: () => void;
  addPlacement: (x: number, y: number, tile: Tile) => void;
  removePlacement: (tileId: string) => void;
  clearPlacements: () => void;
  submitMove: () => void;
  passTurn: () => void;
  swapTiles: (tileIds: string[]) => void;
  playAgain: () => void;
  startGame: () => void;
  sendChatMessage: (message: string) => void;
  setError: (error: string | null) => void;
  joinAsSpectator: () => void;
  declineSpectator: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  socket: null,
  roomId: null,
  username: typeof window !== 'undefined' ? localStorage.getItem('game_username') : null,
  sessionId: typeof window !== 'undefined' ? localStorage.getItem('game_session_id') : null,
  state: null,
  placements: [],
  chatMessages: [],
  error: null,
  isSpectator: false,
  spectatorOffer: null,

  connectSocket: (username, roomId, isOffline) => {
    const existingSocket = get().socket;
    if (existingSocket) {
      existingSocket.disconnect();
    }

    const socketUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const socket = io(socketUrl);

    set({ socket, roomId, username, error: null, placements: [], chatMessages: [], isSpectator: false, spectatorOffer: null });
    if (typeof window !== 'undefined') {
      localStorage.setItem('game_username', username);
    }

    socket.on('connect', () => {
      console.log('Connected to game server:', socket.id);
      const savedSession = get().sessionId;
      socket.emit(GameEvents.JOIN_ROOM, {
        roomId,
        username,
        sessionId: savedSession || undefined,
        isOffline,
      });
    });

    socket.on(GameEvents.ROOM_STATE, (data: { state: GameState; sessionId?: string; isSpectator?: boolean }) => {
      set({ state: data.state });
      if (data.isSpectator) {
        set({ isSpectator: true });
      }
      if (data.sessionId) {
        localStorage.setItem('game_session_id', data.sessionId);
        set({ sessionId: data.sessionId });
      }
    });

    socket.on(GameEvents.CHAT_MESSAGE, (msg: { sender: string; message: string }) => {
      set((s) => ({ chatMessages: [...s.chatMessages, msg] }));
    });

    socket.on(GameEvents.ERROR, (err: { message: string }) => {
      set({ error: err.message });
      
      // If we haven't successfully joined a room yet (state is still null),
      // we should disconnect and return to the lobby so the user can see the error.
      if (!get().state) {
        socket.disconnect();
        set({ socket: null, roomId: null, placements: [], chatMessages: [] });
      }

      // Clear error after 4 seconds
      setTimeout(() => {
        set({ error: null });
      }, 4000);
    });

    socket.on(GameEvents.SPECTATOR_OFFER, (data: SpectatorOffer) => {
      set({ spectatorOffer: data });
    });

    socket.on(GameEvents.GAME_START, (data: { state: GameState }) => {
      set({ state: data.state });
    });

    socket.on(GameEvents.GAME_OVER, (data: { state: GameState; winnerName: string }) => {
      set({ state: data.state });
      set((s) => ({
        chatMessages: [
          ...s.chatMessages,
          { sender: 'System', message: `Oyun bitti! Kazanan: ${data.winnerName}` },
        ],
      }));
    });
  },

  disconnectSocket: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
    }
    set({ socket: null, state: null, placements: [], isSpectator: false, spectatorOffer: null });
  },

  leaveRoom: () => {
    const { socket, roomId } = get();
    if (socket && roomId) {
      socket.emit(GameEvents.LEAVE_ROOM, { roomId });
      socket.disconnect();
    }
    // Keep localStorage items (game_username, game_session_id) intact
    // so the player can rejoin the same room later.
    set({ socket: null, state: null, placements: [], roomId: null, chatMessages: [], isSpectator: false, spectatorOffer: null });
  },

  joinAsSpectator: () => {
    const { socket, spectatorOffer, username } = get();
    if (!socket || !spectatorOffer || !username) return;

    socket.emit(GameEvents.JOIN_ROOM, {
      roomId: spectatorOffer.roomId,
      username,
      asSpectator: true,
    });
    set({ spectatorOffer: null });
  },

  declineSpectator: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
    }
    set({ socket: null, roomId: null, spectatorOffer: null, placements: [], chatMessages: [] });
  },

  addPlacement: (x, y, tile) => {
    const { placements, state } = get();
    if (!state) return;

    // Check if cell already has a tile on board
    if (state.board[y][x].tile) return;

    // Check if cell already has a temporary placement
    const existing = placements.find((p) => p.x === x && p.y === y);
    if (existing) return;

    const newPlacement: TemporaryPlacement = {
      x,
      y,
      tileId: tile.id,
      char: tile.char,
      score: tile.score,
    };

    set({ placements: [...placements, newPlacement] });
  },

  removePlacement: (tileId) => {
    const { placements } = get();
    set({ placements: placements.filter((p) => p.tileId !== tileId) });
  },

  clearPlacements: () => {
    set({ placements: [] });
  },

  submitMove: () => {
    const { socket, roomId, placements } = get();
    if (!socket || !roomId || placements.length === 0) return;

    const payload: PlayMovePayload = {
      roomId,
      placements: placements.map((p) => ({
        x: p.x,
        y: p.y,
        tileId: p.tileId,
      })),
    };

    socket.emit(GameEvents.PLAY_MOVE, payload);
    set({ placements: [] }); // Clear temp placements after submit
  },

  passTurn: () => {
    const { socket, roomId } = get();
    if (!socket || !roomId) return;
    socket.emit(GameEvents.PASS_TURN, { roomId });
    set({ placements: [] });
  },

  swapTiles: (tileIds) => {
    const { socket, roomId } = get();
    if (!socket || !roomId || tileIds.length === 0) return;
    socket.emit(GameEvents.SWAP_TILES, { roomId, tileIds });
    set({ placements: [] });
  },

  playAgain: () => {
    const { socket, roomId } = get();
    if (!socket || !roomId) return;
    socket.emit(GameEvents.PLAY_AGAIN, { roomId });
  },

  startGame: () => {
    const { socket, roomId } = get();
    if (!socket || !roomId) return;
    socket.emit(GameEvents.START_GAME, { roomId });
  },

  sendChatMessage: (message) => {
    const { socket, roomId, username } = get();
    if (!socket || !roomId || !username || !message.trim()) return;

    socket.emit(GameEvents.SEND_CHAT, {
      roomId,
      message: message.trim(),
      username,
    });
  },

  setError: (error) => set({ error }),
}));

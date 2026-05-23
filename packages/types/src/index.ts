export enum CellBonus {
  NORMAL = 'NORMAL',
  DL = 'DL', // Double Letter
  TL = 'TL', // Triple Letter
  DW = 'DW', // Double Word
  TW = 'TW', // Triple Word
}

export interface Tile {
  id: string;
  char: string;
  score: number;
}

export interface Cell {
  x: number;
  y: number;
  bonus: CellBonus;
  tile: Tile | null;
}

export interface Player {
  id: string; // Socket ID / Session ID
  username: string;
  score: number;
  rack: Tile[]; // Oyuncunun elindeki harfler (ıstaka)
}

export interface GameState {
  board: Cell[][]; // 15x15 grid
  players: Player[];
  activePlayerId: string | null;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  bagCount: number; // Torbadaki kalan harf sayısı
  turnTimeLeft: number; // Kalan süre (saniye)
  winnerId: string | null;
  isOffline?: boolean;
  consecutivePasses?: number;
  seriesScore?: Record<string, number>; // H2H Series score: username -> wins count
  playAgainRequests?: string[]; // Player IDs who requested play again
}

export interface Room {
  id: string;
  name: string;
  gameState: GameState;
}

// WebSocket Event Names
export enum GameEvents {
  // Client -> Server
  JOIN_ROOM = 'join_room',
  LEAVE_ROOM = 'leave_room',
  PLAY_MOVE = 'play_move',
  PASS_TURN = 'pass_turn',
  SWAP_TILES = 'swap_tiles',
  SEND_CHAT = 'send_chat',
  PLAY_AGAIN = 'play_again',
  START_GAME = 'start_game',

  // Server -> Client
  ROOM_STATE = 'room_state',
  GAME_START = 'game_start',
  GAME_OVER = 'game_over',
  ERROR = 'game_error',
  CHAT_MESSAGE = 'chat_message',
  PLAYER_DISCONNECTED = 'player_disconnected',
  PLAYER_RECONNECTED = 'player_reconnected',
  SPECTATOR_OFFER = 'spectator_offer',
}

// WebSocket Payloads
export interface JoinRoomPayload {
  roomId: string;
  username: string;
  sessionId?: string; // Reconnection için client'ın localstorage'ındaki session_id
  isOffline?: boolean;
  asSpectator?: boolean; // İzleyici olarak katılma talebi
}

export interface PlayMovePayload {
  roomId: string;
  // Kelime yerleştirme hamlesi: hangi hücreye hangi harf (tile id ve yerleştirilen harf)
  placements: {
    x: number;
    y: number;
    tileId: string;
  }[];
}

export interface SwapTilesPayload {
  roomId: string;
  tileIds: string[];
}

export interface ChatPayload {
  roomId: string;
  message: string;
}

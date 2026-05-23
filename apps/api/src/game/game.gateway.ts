import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { User } from '../database/entities/user.entity';
import { GameHistory } from '../database/entities/game-history.entity';
import { RedisService } from '../redis/redis.service';
import { GameService } from './game.service';
import { GameEvents, JoinRoomPayload, PlayMovePayload, GameState, Player, Tile, Cell, SwapTilesPayload } from '@game/types';
import { randomUUID } from 'crypto';

@WebSocketGateway({ cors: { origin: '*' } })
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server: Server;

  private timerInterval: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(GameHistory) private historyRepository: Repository<GameHistory>,
    private redisService: RedisService,
    private gameService: GameService,
  ) {}

  onModuleInit() {
    this.startServerTimerLoop();
  }

  onModuleDestroy() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }

  private startServerTimerLoop() {
    this.timerInterval = setInterval(async () => {
      try {
        const roomIds = await this.redisService.getAllActiveRoomIds();
        for (const roomId of roomIds) {
          const state = await this.redisService.getGameState(roomId);
          if (!state || state.status !== 'PLAYING') continue;

          if (state.turnTimeLeft > 0) {
            state.turnTimeLeft -= 1;
            await this.redisService.saveGameState(roomId, state);
            this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
          } else {
            console.log(`[Timer] Time expired for active player in room ${roomId}. Shifting turn...`);
            const activePlayer = state.players.find(p => p.id === state.activePlayerId);
            const activeUsername = activePlayer?.username || 'Oyuncu';

            const nextPlayer = state.players.find(p => p.id !== state.activePlayerId);
            state.activePlayerId = nextPlayer ? nextPlayer.id : state.activePlayerId;
            state.turnTimeLeft = 60;
            state.consecutivePasses = (state.consecutivePasses || 0) + 1;

            this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
              sender: 'Sistem',
              message: `${activeUsername} oyuncusunun süresi doldu! Sıra diğer oyuncuya geçti.`,
            });

            const isGameOver = await this.checkAndHandleGameOver(roomId, state);
            if (isGameOver) continue;

            await this.redisService.saveGameState(roomId, state);
            this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });

            if (state.status === 'PLAYING' && state.activePlayerId === 'bot-player-id') {
              this.triggerBotTurn(roomId);
            }
          }
        }
      } catch (error) {
        console.error('[Timer Loop Error]:', error);
      }
    }, 1000);
  }

  async handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage(GameEvents.JOIN_ROOM)
  async handleJoinRoom(client: Socket, payload: JoinRoomPayload) {
    const { roomId, username } = payload;
    let sessionId = payload.sessionId || randomUUID();

    // 1. PostgreSQL Check/Create User (Cold Data)
    let user = await this.userRepository.findOne({ where: { username } });
    if (!user) {
      user = this.userRepository.create({ username });
      await this.userRepository.save(user);
    }

    // 2. Reconnection Logic
    if (payload.sessionId) {
      const activeSession = await this.redisService.getSession(payload.sessionId);
      if (activeSession && activeSession.roomId === roomId) {
        sessionId = payload.sessionId;
        await client.join(roomId);
        
        const state: GameState | null = await this.redisService.getGameState(roomId);
        if (state) {
          const player = state.players.find(p => p.username.toLowerCase() === username.toLowerCase());
          if (player) {
            const oldId = player.id;
            player.id = client.id;
            if (state.activePlayerId === oldId) {
              state.activePlayerId = client.id;
            }
            if (state.playAgainRequests) {
              const reqIdx = state.playAgainRequests.indexOf(oldId);
              if (reqIdx !== -1) {
                state.playAgainRequests[reqIdx] = client.id;
              }
            }
          }
          await this.redisService.saveGameState(roomId, state);
          await this.redisService.setSession(sessionId, { username, roomId, socketId: client.id });

          client.emit(GameEvents.ROOM_STATE, { state, sessionId });
          this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
            sender: 'Sistem',
            message: `${username} oyuna tekrar bağlandı.`,
          });
          return;
        }
      }
    }

    // 3. Normal Join Game
    let state: GameState | null = await this.redisService.getGameState(roomId);

    if (state) {
      const playerExists = state.players.some(p => p.username.toLowerCase() === username.toLowerCase());
      const isGameStarted = state.status === 'PLAYING' || state.status === 'FINISHED';

      if (isGameStarted && !playerExists) {
        if (payload.asSpectator) {
          // Join as spectator: join socket room to receive updates, but don't add to players
          await client.join(roomId);
          client.emit(GameEvents.ROOM_STATE, { state, isSpectator: true });
          this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
            sender: 'Sistem',
            message: `👁️ ${username} izleyici olarak katıldı.`,
          });
          return;
        }

        // Offer spectator mode instead of hard blocking
        client.emit(GameEvents.SPECTATOR_OFFER, {
          roomId,
          message: 'Bu oyun zaten başladı! İzleyici olarak katılmak ister misiniz?',
          playerCount: state.players.length,
        });
        return;
      }
    }

    await client.join(roomId);
    await this.redisService.setSession(sessionId, { username, roomId, socketId: client.id });

    if (!state) {
      state = {
        board: this.gameService.createInitialBoard(),
        players: [],
        activePlayerId: null,
        status: 'WAITING',
        bagCount: 0,
        turnTimeLeft: 60,
        winnerId: null,
        isOffline: payload.isOffline || false,
        consecutivePasses: 0,
      };
    }

    let bag = (state as any).bag;
    if (!bag || bag.length === 0) {
      bag = this.gameService.createLetterBag();
      (state as any).bag = bag;
      state.bagCount = bag.length;
    }

    let player = state.players.find(p => p.username.toLowerCase() === username.toLowerCase());
    if (!player) {
      if (state.players.length >= 4) {
        client.emit(GameEvents.ERROR, { message: 'Oda dolu! (En fazla 4 oyuncu katılabilir)' });
        return;
      }

      const { drawn, remaining } = this.gameService.drawTiles(bag, 7);

      player = {
        id: client.id,
        username,
        score: 0,
        rack: drawn,
      };

      state.players.push(player);
      state.bagCount = remaining.length;
      (state as any).bag = remaining;
      bag = remaining;
    } else {
      const oldId = player.id;
      player.id = client.id;
      if (state.activePlayerId === oldId) {
        state.activePlayerId = client.id;
      }
      if (state.playAgainRequests) {
        const reqIdx = state.playAgainRequests.indexOf(oldId);
        if (reqIdx !== -1) {
          state.playAgainRequests[reqIdx] = client.id;
        }
      }
    }

    // Automatically add Bot player if room is offline mode
    if (state.isOffline && !state.players.some(p => p.id === 'bot-player-id')) {
      const { drawn: botDrawn, remaining: botRemaining } = this.gameService.drawTiles(bag, 7);
      const botPlayer = {
        id: 'bot-player-id',
        username: 'Bilgisayar (Bot)',
        score: 0,
        rack: botDrawn,
      };
      state.players.push(botPlayer);
      state.bagCount = botRemaining.length;
      (state as any).bag = botRemaining;
    }

    // In Offline Bot games, auto-start immediately when Bot joins
    if (state.isOffline && state.players.length === 2 && state.status === 'WAITING') {
      state.status = 'PLAYING';
      state.activePlayerId = state.players[0].id;
      this.server.to(roomId).emit(GameEvents.GAME_START, { state });
    }

    await this.redisService.saveGameState(roomId, state);
    this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state, sessionId });

    // Notify room of connection/reconnection
    const isGameStarted = state.status === 'PLAYING' || state.status === 'FINISHED';
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: 'Sistem',
      message: isGameStarted 
        ? `${username} oyuna tekrar bağlandı.`
        : `${username} odaya katıldı.`,
    });

    // Trigger bot turn if starting turn is bot's turn
    if (state.status === 'PLAYING' && state.activePlayerId === 'bot-player-id') {
      this.triggerBotTurn(roomId);
    }
  }

  @SubscribeMessage(GameEvents.PLAY_MOVE)
  async handlePlayMove(client: Socket, payload: PlayMovePayload) {
    const { roomId, placements } = payload;
    const state: GameState | null = await this.redisService.getGameState(roomId);

    if (!state || state.status !== 'PLAYING') {
      client.emit(GameEvents.ERROR, { message: 'Oyun aktif değil.' });
      return;
    }

    if (state.activePlayerId !== client.id) {
      client.emit(GameEvents.ERROR, { message: 'Sıra sizde değil.' });
      return;
    }

    const player = state.players.find(p => p.id === client.id);
    if (!player) {
      client.emit(GameEvents.ERROR, { message: 'Oyuncu bulunamadı.' });
      return;
    }

    const validationPlacements = [];
    for (const p of placements) {
      const tile = player.rack.find(t => t.id === p.tileId);
      if (!tile) {
        client.emit(GameEvents.ERROR, { message: 'Istakanızda bu harf bulunmuyor.' });
        return;
      }
      validationPlacements.push({ x: p.x, y: p.y, tile });
    }

    const result = this.gameService.validateMoveAndCalculateScore(state.board, validationPlacements);
    if (!result.isValid) {
      client.emit(GameEvents.ERROR, { message: result.error || 'Geçersiz hamle.' });
      return;
    }

    // TDK API Verification
    const isWordValid = await this.gameService.verifyWordWithTDK(result.word);
    if (!isWordValid) {
      client.emit(GameEvents.ERROR, { message: `"${result.word}" TDK sözlüğünde bulunamadı.` });
      return;
    }

    // Apply Placements to Board
    for (const p of validationPlacements) {
      state.board[p.y][p.x].tile = p.tile;
      player.rack = player.rack.filter(t => t.id !== p.tile.id);
    }

    // Draw tiles
    const bag: Tile[] = (state as any).bag || [];
    const tilesNeeded = 7 - player.rack.length;
    const { drawn, remaining } = this.gameService.drawTiles(bag, tilesNeeded);

    player.rack.push(...drawn);
    player.score += result.score;
    state.bagCount = remaining.length;
    (state as any).bag = remaining;

    // Toggle active player (generic multiplayer rotation)
    const activeIndex = state.players.findIndex(p => p.id === client.id);
    const nextIndex = (activeIndex + 1) % state.players.length;
    state.activePlayerId = state.players[nextIndex].id;
    state.turnTimeLeft = 60;

    state.consecutivePasses = 0;
    const isGameOver = await this.checkAndHandleGameOver(roomId, state);
    if (isGameOver) return;

    await this.redisService.saveGameState(roomId, state);
    this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: 'System',
      message: `${player.username} placed "${result.word}" (+${result.score} pts).`,
    });

    if (state.status === 'PLAYING' && state.activePlayerId === 'bot-player-id') {
      this.triggerBotTurn(roomId);
    }
  }

  @SubscribeMessage(GameEvents.PASS_TURN)
  async handlePassTurn(client: Socket, payload: { roomId: string }) {
    const { roomId } = payload;
    const state: GameState | null = await this.redisService.getGameState(roomId);

    if (!state || state.status !== 'PLAYING') return;
    if (state.activePlayerId !== client.id) return;

    state.consecutivePasses = (state.consecutivePasses || 0) + 1;
    const isGameOver = await this.checkAndHandleGameOver(roomId, state);
    if (isGameOver) return;

    const activeIndex = state.players.findIndex(p => p.id === client.id);
    const nextIndex = (activeIndex + 1) % state.players.length;
    state.activePlayerId = state.players[nextIndex].id;
    state.turnTimeLeft = 60;

    await this.redisService.saveGameState(roomId, state);
    this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
    
    const player = state.players.find(p => p.id === client.id);
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: 'System',
      message: `${player?.username || 'Player'} sırasını pas geçti.`,
    });

    if (state.status === 'PLAYING' && state.activePlayerId === 'bot-player-id') {
      this.triggerBotTurn(roomId);
    }
  }

  @SubscribeMessage(GameEvents.SEND_CHAT)
  async handleChat(client: Socket, payload: { roomId: string; message: string; username: string }) {
    const { roomId, message, username } = payload;
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: username,
      message,
    });
  }

  @SubscribeMessage(GameEvents.LEAVE_ROOM)
  async handleLeaveRoom(client: Socket, payload: { roomId: string }) {
    const { roomId } = payload;
    console.log(`[Leave Room] Client ${client.id} is leaving room ${roomId}`);

    const state = await this.redisService.getGameState(roomId);

    if (state) {
      const leavingPlayer = state.players.find(p => p.id === client.id);
      const leavingUsername = leavingPlayer?.username || 'Oyuncu';

      // If the game hasn't started yet (WAITING), remove the player entirely
      if (state.status === 'WAITING') {
        state.players = state.players.filter(p => p.id !== client.id);

        if (state.players.length === 0) {
          // Last player left, delete the room
          await this.redisService.deleteGameState(roomId);
        } else {
          await this.redisService.saveGameState(roomId, state);
          this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
        }

        this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
          sender: 'Sistem',
          message: `${leavingUsername} odadan ayrıldı.`,
        });
      } else {
        // Game is PLAYING or FINISHED — keep the state intact for re-entry.
        // If it was this player's turn, skip to the next player.
        if (state.status === 'PLAYING' && state.activePlayerId === client.id) {
          const activeIndex = state.players.findIndex(p => p.id === client.id);
          const nextIndex = (activeIndex + 1) % state.players.length;
          state.activePlayerId = state.players[nextIndex].id;
          state.turnTimeLeft = 60;
        }

        await this.redisService.saveGameState(roomId, state);
        this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
        this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
          sender: 'Sistem',
          message: `${leavingUsername} oyundan ayrıldı. Aynı oda kodu ile tekrar katılabilir.`,
        });
      }
    }

    await client.leave(roomId);
  }

  @SubscribeMessage(GameEvents.PLAY_AGAIN)
  async handlePlayAgain(client: Socket, payload: { roomId: string }) {
    const { roomId } = payload;
    const state: GameState | null = await this.redisService.getGameState(roomId);

    if (!state || state.status !== 'FINISHED') {
      client.emit(GameEvents.ERROR, { message: 'Aktif bitmiş bir oyun bulunamadı.' });
      return;
    }

    const player = state.players.find(p => p.id === client.id);
    if (!player) {
      client.emit(GameEvents.ERROR, { message: 'Oyuncu bulunamadı.' });
      return;
    }

    if (!state.playAgainRequests) {
      state.playAgainRequests = [];
    }

    if (!state.playAgainRequests.includes(client.id)) {
      state.playAgainRequests.push(client.id);
    }

    const isBotGame = state.isOffline || state.players.some(p => p.id === 'bot-player-id');
    const bothApproved = isBotGame || state.playAgainRequests.length === 2;

    if (bothApproved) {
      // RESET ROOM FOR NEW GAME
      const seriesScore = state.seriesScore || {};
      
      // Create new letter bag
      let bag = this.gameService.createLetterBag();
      
      // Reset players scores & racks
      for (const p of state.players) {
        p.score = 0;
        if (p.id === 'bot-player-id') {
          const { drawn: botDrawn, remaining: botRemaining } = this.gameService.drawTiles(bag, 7);
          p.rack = botDrawn;
          bag = botRemaining;
        } else {
          const { drawn, remaining } = this.gameService.drawTiles(bag, 7);
          p.rack = drawn;
          bag = remaining;
        }
      }

      state.board = this.gameService.createInitialBoard();
      (state as any).bag = bag;
      state.bagCount = bag.length;
      state.status = 'PLAYING';
      state.turnTimeLeft = 60;
      state.winnerId = null;
      state.consecutivePasses = 0;
      state.playAgainRequests = [];
      state.seriesScore = seriesScore;

      // Select active player (last winner or first player)
      state.activePlayerId = state.players[0].id;

      await this.redisService.saveGameState(roomId, state);
      this.server.to(roomId).emit(GameEvents.GAME_START, { state });
      this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });

      const scoresList = Object.entries(seriesScore)
        .map(([name, score]) => `${name}: ${score}`)
        .join(' - ');

      this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
        sender: 'Sistem',
        message: `Yeni oyun başladı! Seri Skoru: ${scoresList || '0 - 0'}`,
      });

      if (state.activePlayerId === 'bot-player-id') {
        this.triggerBotTurn(roomId);
      }
    } else {
      // Only one player requested
      await this.redisService.saveGameState(roomId, state);
      this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
      this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
        sender: 'Sistem',
        message: `${player.username} tekrar oynamak istiyor. Katılmak için "Tekrar Oyna" butonuna tıklayın!`,
      });
    }
  }

  @SubscribeMessage(GameEvents.START_GAME)
  async handleStartGame(client: Socket, payload: { roomId: string }) {
    const { roomId } = payload;
    const state = await this.redisService.getGameState(roomId);
    if (!state || state.status !== 'WAITING') return;

    if (state.players.length < 2) {
      client.emit(GameEvents.ERROR, { message: 'Oyunu başlatmak için en az 2 oyuncu gereklidir.' });
      return;
    }

    // Verify requester is owner (first player in list)
    if (state.players[0].id !== client.id) {
      client.emit(GameEvents.ERROR, { message: 'Yalnızca oda sahibi oyunu başlatabilir.' });
      return;
    }

    state.status = 'PLAYING';
    state.activePlayerId = state.players[0].id;
    state.turnTimeLeft = 60;

    await this.redisService.saveGameState(roomId, state);
    this.server.to(roomId).emit(GameEvents.GAME_START, { state });
    this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: 'Sistem',
      message: 'Oda sahibi oyunu başlattı! Herkese başarılar!',
    });
  }

  private async triggerBotTurn(roomId: string) {
    setTimeout(async () => {
      try {
        const state = await this.redisService.getGameState(roomId);
        if (!state || state.status !== 'PLAYING' || state.activePlayerId !== 'bot-player-id') {
          return;
        }

        const botPlayer = state.players.find(p => p.id === 'bot-player-id');
        if (!botPlayer) return;

        console.log('[Bot] Simulating bot turn...');
        const botMove = await this.gameService.makeBotMove(state, botPlayer);

        if (botMove) {
          const { placements, word, score } = botMove;

          // Apply Placements to Board
          for (const p of placements) {
            state.board[p.y][p.x].tile = p.tile;
            botPlayer.rack = botPlayer.rack.filter(t => t.id !== p.tile.id);
          }

          // Draw new tiles for the bot
          const bag: Tile[] = (state as any).bag || [];
          const tilesNeeded = 7 - botPlayer.rack.length;
          const { drawn, remaining } = this.gameService.drawTiles(bag, tilesNeeded);

          botPlayer.rack.push(...drawn);
          botPlayer.score += score;
          state.bagCount = remaining.length;
          (state as any).bag = remaining;

          // Toggle active player back to human
          const humanPlayer = state.players.find(p => p.id !== 'bot-player-id');
          state.activePlayerId = humanPlayer ? humanPlayer.id : 'bot-player-id';
          state.turnTimeLeft = 60;

          state.consecutivePasses = 0;
          const isGameOver = await this.checkAndHandleGameOver(roomId, state);
          if (isGameOver) return;

          await this.redisService.saveGameState(roomId, state);
          this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
          this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
            sender: 'System',
            message: `Bilgisayar (Bot) "${word}" kelimesini oynadı (+${score} puan).`,
          });
        } else {
          // No valid moves found, bot passes turn
          console.log('[Bot] No valid moves found. Bot passes.');
          state.consecutivePasses = (state.consecutivePasses || 0) + 1;
          const isGameOver = await this.checkAndHandleGameOver(roomId, state);
          if (isGameOver) return;

          const humanPlayer = state.players.find(p => p.id !== 'bot-player-id');
          state.activePlayerId = humanPlayer ? humanPlayer.id : 'bot-player-id';
          state.turnTimeLeft = 60;

          await this.redisService.saveGameState(roomId, state);
          this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
          this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
            sender: 'System',
            message: `Bilgisayar (Bot) sırasını pas geçti.`,
          });
        }
      } catch (error) {
        console.error('[Bot Turn Execution Error]:', error);
      }
    }, 1500);
  }

  @SubscribeMessage(GameEvents.SWAP_TILES)
  async handleSwapTiles(client: Socket, payload: SwapTilesPayload) {
    const { roomId, tileIds } = payload;
    const state: GameState | null = await this.redisService.getGameState(roomId);
    if (!state || state.status !== 'PLAYING') return;
    if (state.activePlayerId !== client.id) {
      client.emit(GameEvents.ERROR, { message: 'Sıra sizde değil.' });
      return;
    }

    const player = state.players.find(p => p.id === client.id);
    if (!player) return;

    // Verify player has all requested tiles
    const verifiedTiles: Tile[] = [];
    const rackCopy = [...player.rack];
    for (const tid of tileIds) {
      const idx = rackCopy.findIndex(t => t.id === tid);
      if (idx === -1) {
        client.emit(GameEvents.ERROR, { message: 'Istakanızda bu harfler bulunmuyor.' });
        return;
      }
      verifiedTiles.push(rackCopy[idx]);
      rackCopy.splice(idx, 1);
    }

    const bag: Tile[] = (state as any).bag || [];
    if (bag.length < tileIds.length) {
      client.emit(GameEvents.ERROR, { message: 'Torbadaki harf sayısı yetersiz!' });
      return;
    }

    // Remove tiles from rack
    player.rack = player.rack.filter(t => !tileIds.includes(t.id));

    // Draw new tiles
    const { drawn, remaining } = this.gameService.drawTiles(bag, tileIds.length);
    player.rack.push(...drawn);

    // Return old tiles to bag and shuffle
    remaining.push(...verifiedTiles);
    const shuffledBag = remaining.sort(() => Math.random() - 0.5);

    state.bagCount = shuffledBag.length;
    (state as any).bag = shuffledBag;

    // Exchanging tiles counts as active turn, reset consecutive passes
    state.consecutivePasses = 0;

    const activeIndex = state.players.findIndex(p => p.id === client.id);
    const nextIndex = (activeIndex + 1) % state.players.length;
    state.activePlayerId = state.players[nextIndex].id;
    state.turnTimeLeft = 60;

    await this.redisService.saveGameState(roomId, state);
    this.server.to(roomId).emit(GameEvents.ROOM_STATE, { state });
    this.server.to(roomId).emit(GameEvents.CHAT_MESSAGE, {
      sender: 'System',
      message: `${player.username} ${tileIds.length} adet taş değiştirdi.`,
    });

    if (state.status === 'PLAYING' && state.activePlayerId === 'bot-player-id') {
      this.triggerBotTurn(roomId);
    }
  }

  private async checkAndHandleGameOver(roomId: string, state: GameState): Promise<boolean> {
    const hasUsedAllTiles = state.bagCount === 0 && state.players.some(p => p.rack.length === 0);
    const hasConsecutivePasses = (state.consecutivePasses || 0) >= 4;

    if (hasUsedAllTiles || hasConsecutivePasses) {
      state.status = 'FINISHED';

      // rules.md: Kalan taşların puan değerinin düşülmesi/eklenmesi
      const rackScores: Record<string, number> = {};
      for (const p of state.players) {
        rackScores[p.id] = this.gameService.calculateRackScore(p.rack);
        p.score = Math.max(0, p.score - rackScores[p.id]);
      }

      if (hasUsedAllTiles) {
        const emptyRackPlayer = state.players.find(p => p.rack.length === 0);
        if (emptyRackPlayer) {
          let sumOtherRacks = 0;
          for (const p of state.players) {
            if (p.id !== emptyRackPlayer.id) {
              sumOtherRacks += rackScores[p.id];
            }
          }
          emptyRackPlayer.score += sumOtherRacks;
        }
      }

      const winner = state.players.reduce((prev, current) => (prev.score > current.score ? prev : current));
      state.winnerId = winner.id;

      // Series Score tracking
      if (!state.seriesScore) {
        state.seriesScore = {};
      }
      state.seriesScore[winner.username] = (state.seriesScore[winner.username] || 0) + 1;
      for (const p of state.players) {
        if (state.seriesScore[p.username] === undefined) {
          state.seriesScore[p.username] = 0;
        }
      }

      // Persist to PostgreSQL Database
      const scoresMap: Record<string, number> = {};
      for (const p of state.players) {
        scoresMap[p.username] = p.score;
        if (p.id !== 'bot-player-id') {
          const userRec = await this.userRepository.findOne({ where: { username: p.username } });
          if (userRec) {
            userRec.gamesPlayed += 1;
            userRec.totalScore += p.score;
            if (p.id === winner.id) {
              userRec.winsCount += 1;
            }
            await this.userRepository.save(userRec);
          }
        }
      }

      const history = this.historyRepository.create({
        roomId,
        winnerId: winner.id,
        winnerName: winner.username,
        scores: scoresMap,
      });
      await this.historyRepository.save(history);

      await this.redisService.saveGameState(roomId, state);
      this.server.to(roomId).emit(GameEvents.GAME_OVER, { state, winnerName: winner.username });
      return true;
    }
    return false;
  }
}

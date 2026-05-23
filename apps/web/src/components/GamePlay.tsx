import React, { useEffect, useState, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';
import { BoardCell } from './BoardCell';
import confetti from 'canvas-confetti';

export const GamePlay: React.FC = () => {
  const {
    state,
    roomId,
    placements,
    chatMessages,
    error,
    username,
    socket,
    addPlacement,
    removePlacement,
    clearPlacements,
    submitMove,
    passTurn,
    sendChatMessage,
    disconnectSocket,
    swapTiles,
    playAgain,
    startGame,
    isSpectator,
  } = useGameStore();

  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [isExchangeMode, setIsExchangeMode] = useState(false);
  const [selectedExchangeTiles, setSelectedExchangeTiles] = useState<string[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (chatMessages.length > 0) {
      setUnreadCount((prev) => prev + 1);
    }
  }, [chatMessages, isChatOpen]);

  // Reset unread count when chat opens
  useEffect(() => {
    if (isChatOpen) {
      setUnreadCount(0);
    }
  }, [isChatOpen]);

  const me = state?.players.find((p) => p.username === username);

  // Trigger confetti when user wins
  useEffect(() => {
    if (state?.status === 'FINISHED' && me && state.winnerId === me.id) {
      const duration = 5 * 1000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 100 };

      const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

      const interval = setInterval(() => {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
      }, 250);

      return () => clearInterval(interval);
    }
  }, [state?.status, state?.winnerId, me?.id]);

  if (!state) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500"></div>
        <p className="text-slate-400">Odaya bağlanılıyor...</p>
      </div>
    );
  }

  const opponent = state.players.find((p) => p.username !== username);
  const isMyTurn = state.activePlayerId === me?.id;

  // Filter out tiles that are temporarily placed on the board
  const availableRack = me?.rack.filter(
    (tile) => !placements.some((p) => p.tileId === tile.id)
  ) || [];

  const handleDropTile = (x: number, y: number, tileId: string) => {
    const tile = me?.rack.find((t) => t.id === tileId);
    if (tile) {
      addPlacement(x, y, tile);
    }
  };

  const handleRemoveTile = (tileId: string) => {
    removePlacement(tileId);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatInput.trim()) {
      sendChatMessage(chatInput);
      setChatInput('');
    }
  };

  return (
    <div className="h-screen max-h-screen overflow-hidden flex flex-col lg:grid lg:grid-cols-12 gap-4 p-3 lg:p-6 max-w-[1600px] mx-auto w-full text-slate-100 relative">
      {/* Notifications/Errors */}
      {error && (
        <div className="fixed top-6 right-6 z-50 px-6 py-4 bg-rose-600/90 text-white rounded-xl shadow-2xl border border-rose-500/50 backdrop-blur-md animate-bounce">
          <p className="font-semibold text-sm">⚠️ {error}</p>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. MASAÜSTÜ SOL KOLON (Sadece masaüstünde görünür, mobilde gizlenir) */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex lg:col-span-3 flex-col justify-between h-full bg-slate-900/40 border border-slate-800/60 rounded-2xl p-5 space-y-4 shadow-xl backdrop-blur-md">
        <div className="space-y-4">
          {/* Game Title & Room Info */}
          <div className="text-center pb-3 border-b border-slate-800/60">
            <h2 className="text-xl font-black bg-gradient-to-r from-amber-300 via-indigo-300 to-emerald-300 bg-clip-text text-transparent tracking-wide">
              KELİMELİK
            </h2>
            <p className="text-[9px] text-slate-500 uppercase tracking-widest font-semibold mt-0.5">
              Oda Kodu: <span className="text-slate-400 font-mono select-all">{roomId}</span>
            </p>
          </div>

          {/* Turn Indicator Banner / Spectator Badge */}
          {isSpectator ? (
            <div className="py-2.5 px-4 rounded-xl border text-center bg-amber-500/10 border-amber-500/20 text-amber-300 shadow-inner">
              <p className="text-xs uppercase tracking-wider font-extrabold flex items-center justify-center gap-1.5">
                <span className="text-sm">👁️</span>
                İzleyici Modu
              </p>
            </div>
          ) : (
            <div className={`py-2.5 px-4 rounded-xl border text-center transition-all duration-300 ${
              isMyTurn
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300 shadow-inner active-turn'
                : 'bg-slate-800/30 border-slate-800/40 text-slate-400'
            }`}>
              <p className="text-xs uppercase tracking-wider font-extrabold flex items-center justify-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isMyTurn ? 'bg-emerald-400 animate-ping' : 'bg-slate-600'}`} />
                {isMyTurn ? 'Sizin Sıranız' : 'Rakibin Sırası'}
              </p>
            </div>
          )}

          {/* Player Stats Cards (Generic Loop for 2-4 Players) */}
          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {state.players.map((p) => {
              const isCurrent = p.username === username;
              const isTheirTurn = state.activePlayerId === p.id;
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border transition-all duration-300 ${
                    isTheirTurn
                      ? 'bg-indigo-650/15 border-indigo-500/50 shadow-lg ring-1 ring-indigo-500/20 active-turn'
                      : 'bg-slate-900/40 border-slate-800/50'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider">
                        {isCurrent ? 'Oyuncu (Siz)' : 'Oyuncu'}
                      </p>
                      <p className="text-xs font-bold text-slate-200 truncate flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${isTheirTurn ? 'bg-emerald-400 animate-ping' : 'bg-slate-600'}`} />
                        {p.username}
                      </p>
                    </div>
                    <div className="text-right ml-3">
                      <span className="text-[9px] text-indigo-400 font-bold uppercase block tracking-wider">Puan</span>
                      <span className="text-xs font-black text-indigo-300">{p.score} p</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {state.status === 'WAITING' && state.players.length < 2 && (
              <div className="p-3 bg-slate-900/20 border border-slate-800/40 rounded-xl text-center italic text-[10px] text-slate-500 animate-pulse">
                Diğer oyuncular bekleniyor...
              </div>
            )}
          </div>

          {/* Timer & Bag Count */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            {/* Torba */}
            <div className="bg-slate-900/30 border border-slate-800/50 p-3 rounded-xl text-center flex flex-col justify-center items-center shadow-inner">
              <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">Torba</span>
              <span className="text-base font-extrabold text-amber-300/90 mt-1">{state.bagCount} Harf</span>
            </div>

            {/* Süre */}
            {state.status === 'PLAYING' ? (
              <div className={`border p-3 rounded-xl text-center flex flex-col justify-center items-center transition-all duration-350 shadow-inner ${
                state.turnTimeLeft <= 15
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 animate-pulse'
                  : 'bg-slate-900/30 border-slate-800/50 text-indigo-300'
              }`}>
                <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">Kalan Süre</span>
                <span className="text-base font-extrabold mt-1">{state.turnTimeLeft}s</span>
              </div>
            ) : (
              <div className="bg-slate-900/30 border border-slate-800/50 p-3 rounded-xl text-center flex flex-col justify-center items-center">
                <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">Durum</span>
                <span className="text-xs font-black text-slate-350 mt-1">{state.status}</span>
              </div>
            )}
          </div>

          {/* H2H Series Score Card */}
          {state.seriesScore && (
            <div className="series-badge p-3 rounded-xl border flex flex-col items-center justify-center space-y-1 text-center mt-2.5">
              <span className="text-[9px] text-amber-400 font-extrabold uppercase tracking-wider">🏆 SERİ SKORU (H2H)</span>
              <div className="flex items-center justify-center space-x-2 text-xs">
                <span className="font-extrabold text-slate-200">{me?.username}: {state.seriesScore[me?.username || ''] || 0}</span>
                <span className="text-slate-500 font-bold">|</span>
                <span className="font-extrabold text-slate-300">
                  {opponent ? `${opponent.username}: ${state.seriesScore[opponent.username] || 0}` : 'Bot: 0'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Leave Game Button */}
        <div className="pt-3 border-t border-slate-800/60">
          <button
            onClick={disconnectSocket}
            className="w-full py-2.5 bg-rose-950/20 hover:bg-rose-500/20 active:bg-rose-600/30 text-rose-300 hover:text-rose-200 border border-rose-500/20 hover:border-rose-500/40 rounded-xl text-xs font-bold tracking-wider uppercase transition-all duration-200 shadow-md cursor-pointer flex items-center justify-center gap-1.5"
          >
            ❌ Oyundan Çık
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MOBİL MINIMAL DURUM BARİ (Yalnızca mobil ve tabletlerde görünür, dikey yer kaplamaz) */}
      {/* ========================================================================= */}
      <div className="flex lg:hidden justify-between items-center w-full bg-slate-900/50 border border-slate-800/60 rounded-xl px-2.5 py-1.5 shadow-md text-[10px] md:text-xs gap-1.5">
        {/* Oyuncular & Skorlar (Generic Mobile Multi-Player display) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {state.players.map((p) => {
            const isTheirTurn = state.activePlayerId === p.id;
            const isMe = p.username === username;
            return (
              <div
                key={p.id}
                className={`px-1.5 py-0.5 rounded-md border text-[9px] flex items-center transition-all ${
                  isTheirTurn
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 shadow-inner'
                    : 'bg-slate-955/20 border-slate-850/50 text-slate-355'
                }`}
              >
                <span className={`font-semibold ${isMe ? 'text-indigo-350' : ''}`}>{p.username.substring(0, 5)}:</span>
                <span className="font-black ml-0.5">{p.score}</span>
              </div>
            );
          })}

          {/* H2H Series Score in Mobile Header */}
          {state.seriesScore && (
            <div className="px-1.5 py-0.5 bg-gradient-to-r from-amber-500/10 to-purple-500/10 border border-amber-500/20 rounded-md text-[9px] font-bold text-amber-300">
              🏆 {state.seriesScore[me?.username || ''] || 0} - {opponent ? state.seriesScore[opponent.username] || 0 : 0}
            </div>
          )}
        </div>

        {/* Süre & Torba */}
        <div className="flex items-center gap-1.5">
          {state.status === 'PLAYING' && (
            <div className={`px-1.5 py-0.5 rounded-md border font-black ${
              state.turnTimeLeft <= 15 ? 'bg-rose-500/15 border-rose-500/30 text-rose-300 animate-pulse' : 'bg-slate-955/20 border-slate-850/50 text-indigo-350'
            }`}>
              ⏱️ {state.turnTimeLeft}s
            </div>
          )}

          <div className="px-1.5 py-0.5 bg-slate-955/20 border border-slate-850/50 rounded-md text-[9px] text-amber-300/90 font-medium">
            👜 {state.bagCount}
          </div>
        </div>

        {/* Oyundan Çık */}
        <button
          onClick={disconnectSocket}
          className="px-2 py-0.5 bg-rose-950/20 hover:bg-rose-500/20 active:bg-rose-600/30 text-rose-300 border border-rose-500/20 rounded-md font-bold uppercase transition-all cursor-pointer text-[9px] tracking-wider"
        >
          🚪 Çık
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 3. ORTA KOLON: Board (Hücreler), Istaka ve Aksiyonlar */}
      {/* ========================================================================= */}
      <div className="lg:col-span-6 flex flex-col justify-between items-center flex-1 h-full min-h-0 space-y-3 lg:py-1">
        {/* Middle Column Content: Show Board during PLAYING, Show Lobby during WAITING */}
        <div className="w-full flex-1 flex items-center justify-center min-h-0">
          {state.status === 'PLAYING' ? (
            <div className="board-container">
              <div className="scrabble-board">
                {state.board.map((row, y) =>
                  row.map((cell, x) => {
                    const temp = placements.find((p) => p.x === x && p.y === y);
                    return (
                      <BoardCell
                        key={`cell-${x}-${y}`}
                        x={x}
                        y={y}
                        bonus={cell.bonus}
                        tile={cell.tile}
                        tempTile={temp ? { tileId: temp.tileId, char: temp.char, score: temp.score } : null}
                        onDropTile={handleDropTile}
                        onRemoveTile={handleRemoveTile}
                        onClickCell={(cx, cy) => {
                          if (selectedTileId) {
                            handleDropTile(cx, cy, selectedTileId);
                            setSelectedTileId(null); // Clear selection after placement
                          }
                        }}
                      />
                    );
                  })
                )}
              </div>
            </div>
          ) : state.status === 'WAITING' ? (
            <div className="w-full max-w-md bg-slate-900/50 border border-slate-800/80 p-6 rounded-2xl text-center space-y-4 shadow-xl backdrop-blur-md animate-fade-in my-auto">
              <div className="flex h-12 w-12 bg-indigo-500/10 border border-indigo-500/20 rounded-full items-center justify-center mx-auto text-xl animate-pulse">
                🎮
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-black text-slate-100 uppercase tracking-wider">Oda Bekleme Salonu</h2>
                <p className="text-[10px] text-slate-400">
                  Oyuncuların odaya katılması bekleniyor. Oyuncu Sınırı: 4
                </p>
              </div>

              <div className="p-4 bg-slate-955/30 border border-slate-850/60 rounded-xl space-y-2 text-left">
                <p className="text-[9px] text-indigo-400 font-extrabold uppercase tracking-widest">Katılan Oyuncular ({state.players.length}/4)</p>
                <div className="space-y-1.5">
                  {state.players.map((p, idx) => (
                    <div key={p.id} className="flex justify-between items-center text-xs py-1.5 px-3 bg-slate-900/30 border border-slate-800/40 rounded-lg">
                      <span className="font-bold text-slate-200 flex items-center gap-1.5">
                        <span className="text-[9px] text-slate-500 font-mono">#{idx + 1}</span>
                        {p.username}
                        {idx === 0 && <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1 py-0.5 rounded font-extrabold">SAHİP</span>}
                        {p.username === username && <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1 py-0.5 rounded font-extrabold">SİZ</span>}
                      </span>
                      <span className="text-[9px] text-emerald-400 font-medium flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Bağlı
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                {(state.players[0]?.id === socket?.id || (state.players[0]?.username && username && state.players[0].username.trim().toLowerCase() === username.trim().toLowerCase())) ? (
                  <button
                    onClick={startGame}
                    disabled={state.players.length < 2}
                    className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:from-slate-800 disabled:to-slate-900 disabled:opacity-50 text-white font-extrabold rounded-xl shadow-md text-xs transition-all cursor-pointer border border-emerald-500/20"
                  >
                    {state.players.length >= 2 ? 'Oyunu Başlat' : 'En Az 2 Oyuncu Bekleniyor...'}
                  </button>
                ) : (
                  <div className="p-3 bg-slate-950/20 border border-slate-850 rounded-xl text-center">
                    <p className="text-[10px] text-amber-300 italic animate-pulse">
                      Oda sahibinin oyunu başlatması bekleniyor...
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* The Rack & Controls (hidden for spectators) */}
        {state.status === 'PLAYING' && !isSpectator && (
          <div className="w-full bg-slate-900/40 border border-slate-800/60 p-3 lg:p-4 rounded-2xl space-y-2 lg:space-y-3 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[10px] lg:text-xs font-bold text-slate-400 uppercase tracking-wider">
                Istakanız
              </h3>
              <span className="text-[9px] lg:text-[10px] text-indigo-300 font-medium italic">
                {isExchangeMode
                  ? 'Değiştirilecek harfleri seçin'
                  : 'Sürükleyin veya tahtaya dizin'}
              </span>
            </div>

            {/* Letter Rack */}
            <div className="flex justify-center p-2 lg:p-3 bg-slate-955/40 border border-slate-800/80 rounded-xl min-h-[50px] lg:min-h-[64px] gap-1.5 lg:gap-2 overflow-x-auto shadow-inner">
              {availableRack.length === 0 && placements.length === 0 && (
                <p className="text-slate-500 italic text-[10px] lg:text-xs self-center">Istakanız boş.</p>
              )}
              {availableRack.map((tile) => {
                const isSelected = selectedExchangeTiles.includes(tile.id);
                return (
                  <div
                    key={tile.id}
                    draggable={!isExchangeMode}
                    onDragStart={(e) => {
                      if (!isExchangeMode) {
                        e.dataTransfer.setData('text/plain', tile.id);
                      }
                    }}
                    onClick={() => {
                      if (isExchangeMode) {
                        setSelectedExchangeTiles((prev) =>
                          prev.includes(tile.id) ? prev.filter((id) => id !== tile.id) : [...prev, tile.id]
                        );
                      } else {
                        setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
                      }
                    }}
                    className={`w-9 h-9 lg:w-12 lg:h-12 relative font-extrabold border rounded-xl flex flex-col items-center justify-center transition-all duration-150 select-none cursor-pointer ${
                      isExchangeMode
                        ? isSelected
                          ? 'bg-gradient-to-b from-indigo-400 to-indigo-500 text-white border-indigo-300 ring-2 ring-indigo-400/40 scale-95 cursor-pointer animate-pulse'
                          : 'bg-slate-900 text-slate-400 border-slate-800 cursor-pointer opacity-50 hover:opacity-85'
                        : selectedTileId === tile.id
                        ? 'ivory-tile ring-4 ring-amber-400 scale-110 -translate-y-1 shadow-lg shadow-amber-500/30'
                        : 'ivory-tile'
                    }`}
                  >
                    <span className="text-xs lg:text-lg font-extrabold leading-none mt-0.5">{tile.char}</span>
                    <span className="absolute bottom-0.5 right-1 lg:right-1.5 text-[6px] lg:text-[8px] opacity-80 font-semibold">
                      {tile.score}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Move Action Bar */}
            <div className="flex flex-wrap gap-1.5 lg:gap-2 justify-center pt-0.5">
              {!isExchangeMode ? (
                <>
                  <button
                    onClick={clearPlacements}
                    disabled={placements.length === 0}
                    className="flex-1 min-w-[64px] py-1.5 lg:py-2 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 rounded-xl text-[10px] lg:text-xs text-slate-300 font-bold disabled:opacity-40 transition-all cursor-pointer"
                  >
                    Geri Al
                  </button>

                  <button
                    onClick={() => {
                      setIsExchangeMode(true);
                      setSelectedExchangeTiles([]);
                      clearPlacements();
                    }}
                    disabled={!isMyTurn || state.bagCount === 0}
                    className="flex-1 min-w-[64px] py-1.5 lg:py-2 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 rounded-xl text-[10px] lg:text-xs text-slate-300 font-bold disabled:opacity-40 transition-all cursor-pointer"
                  >
                    Taş Değiştir
                  </button>

                  <button
                    onClick={passTurn}
                    disabled={!isMyTurn}
                    className="flex-1 min-w-[64px] py-1.5 lg:py-2 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 rounded-xl text-[10px] lg:text-xs text-slate-300 font-bold disabled:opacity-40 transition-all cursor-pointer"
                  >
                    Pas Geç
                  </button>

                  <button
                    onClick={submitMove}
                    disabled={!isMyTurn || placements.length === 0}
                    className="flex-[2] min-w-[100px] py-1.5 lg:py-2 bg-gradient-to-r from-emerald-600/90 to-teal-500/90 hover:from-emerald-500/90 hover:to-teal-400/90 disabled:from-slate-800 disabled:to-slate-900 disabled:opacity-40 text-emerald-50 font-black rounded-xl text-[10px] lg:text-xs shadow-md hover:shadow-emerald-500/10 transition-all cursor-pointer border border-emerald-500/20 disabled:border-slate-800"
                  >
                    Hamleyi Gönder
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setIsExchangeMode(false)}
                    className="flex-1 py-1.5 lg:py-2 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 rounded-xl text-[10px] lg:text-xs text-slate-300 font-bold transition-all cursor-pointer"
                  >
                    İptal
                  </button>

                  <button
                    onClick={() => {
                      swapTiles(selectedExchangeTiles);
                      setIsExchangeMode(false);
                      setSelectedExchangeTiles([]);
                    }}
                    disabled={selectedExchangeTiles.length === 0}
                    className="flex-[2] py-1.5 lg:py-2 bg-gradient-to-r from-indigo-650 to-purple-600 hover:from-indigo-550 hover:to-purple-500 disabled:from-slate-800 disabled:to-slate-900 disabled:opacity-40 text-indigo-50 font-black rounded-xl text-[10px] lg:text-xs shadow-md hover:shadow-indigo-500/10 transition-all cursor-pointer border border-indigo-500/20 disabled:border-slate-800"
                  >
                    Değiştirmeyi Onayla
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Spectator Info Bar (shown instead of rack for spectators during PLAYING) */}
        {state.status === 'PLAYING' && isSpectator && (
          <div className="w-full bg-amber-500/5 border border-amber-500/20 p-3 lg:p-4 rounded-2xl text-center space-y-2 shadow-xl backdrop-blur-md">
            <p className="text-xs font-bold text-amber-300 flex items-center justify-center gap-2">
              <span className="text-base">👁️</span>
              İzleyici olarak bu maçı canlı izliyorsunuz
            </p>
            <p className="text-[10px] text-slate-400">
              Oyuncuların hamlelerini gerçek zamanlı olarak takip edebilir ve sohbete katılabilirsiniz.
            </p>
            <button
              onClick={disconnectSocket}
              className="mt-1 px-4 py-1.5 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-slate-100 font-bold rounded-xl border border-slate-700/50 transition-all duration-200 cursor-pointer text-[10px]"
            >
              İzlemeyi Bırak
            </button>
          </div>
        )}

        {state.status === 'FINISHED' && (
          <div className="w-full bg-slate-900/40 border border-slate-850 p-4 lg:p-6 rounded-2xl text-center space-y-3 animate-fade-in shadow-xl backdrop-blur-md">
            {!isSpectator && state.winnerId === me?.id ? (
              <h2 className="text-lg lg:text-xl font-extrabold text-emerald-400 animate-bounce">🎉 Tebrikler, Kazandınız! 🎉</h2>
            ) : (
              <h2 className="text-lg lg:text-xl font-extrabold text-rose-400">Oyun Bitti!</h2>
            )}
            <p className="text-xs lg:text-sm text-slate-200">
              Kazanan:{' '}
              <span className="font-extrabold text-indigo-300">
                {state.players.find((p) => p.id === state.winnerId)?.username || 'Rakip'}
              </span>
            </p>

            {/* H2H Series Score */}
            {state.seriesScore && (
              <div className="series-badge max-w-xs mx-auto py-2.5 px-4 rounded-xl border text-center my-3">
                <p className="text-[9px] text-amber-400 font-extrabold uppercase tracking-wider">🏆 Toplam Seri Skoru (H2H)</p>
                <p className="text-xs font-black text-slate-200 mt-1">
                  {state.players.map(p => `${p.username}: ${state.seriesScore?.[p.username] || 0}`).join('  vs  ')}
                </p>
              </div>
            )}

            <div className="flex justify-center space-x-6 pt-1">
              {state.players.map((p) => (
                <div key={p.id} className="text-center">
                  <p className="text-[10px] lg:text-xs text-slate-400">{p.username}</p>
                  <p className="text-sm lg:text-lg font-black text-slate-200">{p.score} p</p>
                </div>
              ))}
            </div>

            {/* Rematch / Rematch Requests Actions (hidden for spectators) */}
            <div className="pt-4 flex flex-col items-center justify-center space-y-2">
              {!isSpectator && (
                <>
                  <button
                    onClick={playAgain}
                    disabled={state.playAgainRequests?.includes(me?.id || '')}
                    className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:from-slate-800 disabled:to-slate-900 disabled:opacity-50 text-white font-extrabold rounded-xl shadow-md text-xs transition-all cursor-pointer border border-emerald-500/20 active:scale-95"
                  >
                    {state.playAgainRequests?.includes(me?.id || '') ? 'Rakip Bekleniyor...' : 'Tekrar Oyna (Rövanş)'}
                  </button>
                  
                  {state.playAgainRequests && state.playAgainRequests.length > 0 && (
                    <p className="text-[10px] text-amber-300 italic animate-pulse">
                      {state.playAgainRequests.includes(me?.id || '')
                        ? 'Rövanş isteğiniz gönderildi, rakip bekleniyor...'
                        : 'Rakibiniz rövanş oynamak istiyor! Katılmak için "Tekrar Oyna"ya tıklayın.'}
                    </p>
                  )}
                </>
              )}

              <button
                onClick={disconnectSocket}
                className="text-[10px] text-slate-400 hover:text-slate-200 underline pt-2 cursor-pointer"
              >
                Lobiye Dön
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. MASAÜSTÜ SAĞ SÜTUN (Masaüstünde her zaman sabit ve geniş olarak kalır) */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex lg:col-span-3 flex-col h-full bg-slate-900/40 border border-slate-800/60 rounded-2xl overflow-hidden shadow-xl backdrop-blur-md min-h-[300px]">
        {/* Chat Header */}
        <div className="p-4 border-b border-slate-800/60 bg-slate-900/50 flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-300 tracking-wide uppercase">
            Oda Sohbeti & Günlük
          </h3>
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
        </div>

        {/* Message Log */}
        <div className="flex-1 p-4 overflow-y-auto space-y-2.5 scroll-smooth">
          {chatMessages.map((msg, idx) => {
            const isSystem = msg.sender === 'System' || msg.sender === 'Sistem';
            return (
              <div
                key={`msg-${idx}`}
                className={`p-2.5 rounded-xl text-xs transition-all duration-200 leading-relaxed border ${
                  isSystem
                    ? 'bg-indigo-950/20 border-indigo-900/30 text-indigo-300 italic shadow-sm'
                    : msg.sender === username
                    ? 'bg-slate-800/45 border-slate-700/40 text-slate-100 ml-4 shadow-sm'
                    : 'bg-slate-955/30 border-slate-800/50 text-slate-300 mr-4 shadow-sm'
                }`}
              >
                {!isSystem && (
                  <p className="text-[9px] text-indigo-400 font-extrabold mb-0.5 tracking-wide">
                    {msg.sender}
                  </p>
                )}
                <p>{msg.message}</p>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {/* Message Input */}
        <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-800/60 bg-slate-900/40 flex gap-2">
          <input
            type="text"
            placeholder="Mesajınızı yazın..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            className="flex-1 px-3 py-1.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-100 text-xs placeholder-slate-650 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer border border-indigo-500/10 active:scale-95"
          >
            Gönder
          </button>
        </form>
      </div>

      {/* ========================================================================= */}
      {/* 5. MOBİL CHAT FAB BUTONU VE POPUP MODAL (Yalnızca mobilde aktiftir) */}
      {/* ========================================================================= */}
      {/* Floating Sohbet İkonu (FAB) - lg:hidden (Repositioned to top-20 right-4 to avoid button overlaps) */}
      <button
        onClick={() => setIsChatOpen(!isChatOpen)}
        className="lg:hidden fixed top-20 right-4 z-40 p-3 bg-gradient-to-br from-indigo-550 to-purple-650 hover:from-indigo-500 hover:to-purple-600 text-white rounded-full shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 border border-indigo-400/40 cursor-pointer flex items-center justify-center"
      >
        <span className="text-lg">💬</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 border border-slate-900 rounded-full text-[9px] font-bold flex items-center justify-center text-white animate-pulse">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Chat Popup Baloncuğu (Modal) - lg:hidden */}
      {isChatOpen && (
        <div className="lg:hidden fixed top-32 right-4 z-50 w-[340px] h-[400px] max-w-[calc(100vw-32px)] bg-[#0f172a]/95 border border-slate-800/90 rounded-2xl flex flex-col overflow-hidden shadow-2xl backdrop-blur-xl animate-fade-in">
          {/* Header */}
          <div className="p-3 bg-slate-900/60 flex items-center justify-between">
            <h3 className="font-bold text-xs text-slate-200 tracking-wide uppercase">
              Oda Sohbeti & Günlük
            </h3>
            <button
              onClick={() => setIsChatOpen(false)}
              className="text-slate-400 hover:text-slate-200 text-xs font-extrabold p-1 hover:bg-slate-800/60 rounded-md transition-all cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Message Log */}
          <div className="flex-1 p-3 overflow-y-auto space-y-2 scroll-smooth">
            {chatMessages.map((msg, idx) => {
              const isSystem = msg.sender === 'System' || msg.sender === 'Sistem';
              return (
                <div
                  key={`msg-${idx}`}
                  className={`p-2 rounded-xl text-xs border ${
                    isSystem
                      ? 'bg-indigo-950/20 border-indigo-900/30 text-indigo-300 italic shadow-sm'
                      : msg.sender === username
                      ? 'bg-slate-800/45 border-slate-700/40 text-slate-100 ml-4'
                      : 'bg-slate-950/30 border-slate-800/50 text-slate-300 mr-4'
                  }`}
                >
                  {!isSystem && (
                    <p className="text-[8px] text-indigo-400 font-extrabold mb-0.5 tracking-wide">
                      {msg.sender}
                    </p>
                  )}
                  <p>{msg.message}</p>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Message Input */}
          <form onSubmit={handleSendMessage} className="p-3.5 border-t border-slate-800/60 bg-slate-900/40 flex gap-2">
            <input
              type="text"
              placeholder="Mesajınızı yazın..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              className="flex-1 px-3 py-1.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-100 text-xs placeholder-slate-650 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 transition-all"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-indigo-650 hover:bg-indigo-600 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer border border-indigo-500/10 active:scale-95"
            >
              Gönder
            </button>
          </form>
        </div>
      )}
    </div>
  );
};



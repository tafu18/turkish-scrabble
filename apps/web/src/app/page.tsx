"use client";

import { useGameStore } from '../store/useGameStore';
import { Lobby } from '../components/Lobby';
import { GamePlay } from '../components/GamePlay';

export default function Home() {
  const { socket, connectSocket, leaveRoom, spectatorOffer, joinAsSpectator, declineSpectator } = useGameStore();

  const handleJoin = (username: string, roomId: string, isOffline?: boolean) => {
    connectSocket(username, roomId, isOffline);
  };

  // Spectator offer dialog: socket is connected but waiting for user's decision
  if (socket && spectatorOffer) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#0b0f19]">
        <div className="glass-panel w-full max-w-sm p-8 rounded-2xl border border-white/10 shadow-2xl relative overflow-hidden text-center space-y-5">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative space-y-3">
            <div className="flex h-14 w-14 bg-amber-500/10 border border-amber-500/20 rounded-full items-center justify-center mx-auto text-2xl">
              👁️
            </div>
            <h2 className="text-lg font-extrabold text-slate-100">Oyun Devam Ediyor</h2>
            <p className="text-sm text-slate-400">
              Bu odada <span className="text-indigo-300 font-bold">{spectatorOffer.playerCount} oyuncu</span> zaten oynuyor.
            </p>
            <p className="text-xs text-amber-300/80 italic">
              Oyuna yeni oyuncu olarak katılamazsınız, ancak izleyici olarak maçı canlı takip edebilirsiniz!
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-2 relative">
            <button
              onClick={joinAsSpectator}
              className="w-full py-3.5 px-6 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 hover:from-amber-500 hover:to-orange-400 text-white font-extrabold rounded-xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30 transform hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer text-sm"
            >
              👁️ İzleyici Olarak Katıl
            </button>
            <button
              onClick={declineSpectator}
              className="w-full py-3 px-6 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-slate-100 font-bold rounded-xl border border-slate-700/50 transition-all duration-200 cursor-pointer text-xs"
            >
              Vazgeç, Lobiye Dön
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (socket) {
    return (
      <main className="h-screen w-screen overflow-hidden bg-[#0b0f19]">
        <GamePlay />
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col justify-between">
      {/* Header */}
      <header className="glass-panel border-b border-white/5 py-4 px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center space-x-3">
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-extrabold text-white shadow-md shadow-indigo-500/20">
            S
          </span>
          <span className="font-bold text-lg tracking-wide text-white">
            Kelimelik<span className="text-indigo-400">Online</span>
          </span>
        </div>

        {socket && (
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-md shadow-emerald-500/50 animate-pulse" />
              <span className="text-xs text-slate-400 font-medium">Bağlı</span>
            </div>
            <button
              onClick={leaveRoom}
              className="px-3.5 py-1.5 bg-red-600/90 hover:bg-red-500 active:bg-red-700 text-xs font-bold text-white rounded-lg border border-red-500/30 cursor-pointer transition-all duration-150 shadow-md shadow-red-500/10 hover:shadow-red-500/20"
            >
              Oyundan Çık
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6">
        {socket ? <GamePlay /> : <Lobby onJoin={handleJoin} />}
      </div>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-slate-500 border-t border-white/5 bg-slate-950/20 mt-12">
        <p>© 2026 Kelimelik Online. Tüm Hakları Saklıdır.</p>
        <p className="mt-1 opacity-75">
          Redis & PostgreSQL Monorepo Oyuncu Platformu
        </p>
      </footer>
    </main>
  );
}


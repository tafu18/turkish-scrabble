import React, { useState } from 'react';
import { useGameStore } from '../store/useGameStore';

interface LobbyProps {
  onJoin: (username: string, roomId: string, isOffline?: boolean) => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onJoin }) => {
  const error = useGameStore(state => state.error);
  const [username, setUsername] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('game_username') || '';
    }
    return '';
  });
  const [roomId, setRoomId] = useState('');
  const [isOffline, setIsOffline] = useState(false);

  const generateRandomRoomId = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim() && roomId.trim()) {
      onJoin(username.trim(), roomId.trim(), isOffline);
    }
  };

  const handleModeChange = (offline: boolean) => {
    setIsOffline(offline);
    if (offline) {
      setRoomId('BOT-KOLAY');
    } else {
      setRoomId('');
    }
  };

  return (
    <div className="min-height-[80vh] flex items-center justify-center px-4 py-12">
      <div className="glass-panel w-full max-w-md p-8 rounded-2xl border border-white/10 shadow-2xl relative overflow-hidden">
        {/* Glow effect backgrounds */}
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="text-center mb-6 relative">
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Kelimelik Online
          </h1>
          <p className="text-sm text-slate-400 mt-2">
            Türkçe Kelime & Strateji Platformu
          </p>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex border-b border-slate-800/80 mb-6 relative z-10">
          <button
            type="button"
            onClick={() => handleModeChange(false)}
            className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-all duration-200 cursor-pointer ${!isOffline
              ? 'border-indigo-500 text-white'
              : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
          >
            Online Oyun
          </button>
          <button
            type="button"
            onClick={() => handleModeChange(true)}
            className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-all duration-200 cursor-pointer ${isOffline
              ? 'border-indigo-500 text-white'
              : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
          >
            Çevrimdışı (Bot'a Karşı)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 relative">
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-2">
              Kullanıcı Adı
            </label>
            <input
              type="text"
              required
              maxLength={15}
              placeholder="Benzersiz bir takma ad girin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 bg-slate-900/60 border border-slate-700/60 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all duration-200"
            />
          </div>

          {!isOffline ? (
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-2">
                Oda Kodu / ID
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="Oda kodunu girin (Örn: LOBI-1)"
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                  className="w-full pl-4 pr-28 py-3 bg-slate-900/60 border border-slate-700/60 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all duration-200"
                />
                <button
                  type="button"
                  onClick={() => setRoomId(generateRandomRoomId())}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-750 text-xs font-semibold text-white rounded-lg border border-indigo-500/20 cursor-pointer transition-all duration-150 shadow-md shadow-indigo-500/10 hover:shadow-indigo-500/20"
                >
                  Oda Oluştur
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-2">
                Antrenman Odası Seçimi
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-900/60 border border-slate-700/60 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all duration-200 cursor-pointer"
              >
                <option value="BOT-KOLAY" className="bg-slate-950 text-white">Kolay Antrenman Odası</option>
                <option value="BOT-ORTA" className="bg-slate-950 text-white">Orta Antrenman Odası</option>
                <option value="BOT-ZOR" className="bg-slate-950 text-white">Zor Antrenman Odası</option>
              </select>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-4 px-6 bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transform hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer"
          >
            {isOffline ? "Bot'a Karşı Başlat" : "Oyuna Katıl"}
          </button>
        </form>

        <div className="mt-8 text-center text-xs text-slate-500 border-t border-slate-800/80 pt-4">
          <p>Çevrimdışı modda yerel TDK kelime listesi kullanılır.</p>
        </div>
      </div>
    </div>
  );
};

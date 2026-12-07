import { navigate, routes } from '../router';
import { formatXp } from '../xp';
import { LevelBadge } from './gamification';

export default function Header({ isAdmin, name, stats, onLogout }) {
  return (
    <header className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex justify-between items-center shadow-md sticky top-0 z-30">
      <button onClick={() => navigate(routes.courses)} className="flex items-center space-x-3">
        <span className="text-2xl font-black bg-gradient-to-r from-green-400 to-emerald-500 bg-clip-text text-transparent">
          Duolabs
        </span>
        <span className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-full font-medium">
          Painel de Exemplo
        </span>
      </button>
      <div className="flex items-center space-x-3">
        {!isAdmin && stats?.player && (
          <button
            onClick={() => navigate(routes.achievements)}
            title="Ver meu progresso"
            className="flex items-center gap-2 bg-gray-950 hover:bg-gray-800 border border-gray-800 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
          >
            <LevelBadge level={stats.level.number} />
            <span className="text-yellow-400">✨ {formatXp(stats.total_xp)} XP</span>
            <span className={stats.streak > 0 ? 'text-orange-400' : 'text-gray-600'}>🔥 {stats.streak}</span>
          </button>
        )}
        <span className="text-sm text-gray-300">
          {name && <span className="font-semibold text-white">{name}</span>}
          {name && ' · '}
          {isAdmin ? 'Administrador 🛡️' : 'Aluno 🟢'}
        </span>
        <button
          onClick={onLogout}
          className="bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-800 text-xs px-3 py-1.5 rounded-lg font-semibold transition"
        >
          Sair
        </button>
      </div>
    </header>
  );
}

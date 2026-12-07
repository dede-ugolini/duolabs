import { LevelBadge, LevelProgress, StreakText } from './gamification';

function NavButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`text-left px-3 py-2 rounded-lg text-sm font-medium transition ${
        active ? 'bg-emerald-600 text-white' : 'hover:bg-gray-800 text-gray-400'
      }`}
    >
      {children}
    </button>
  );
}

// Left column: session info (level and streak for students) and navigation.
export default function Sidebar({ isAdmin, stats, activeTab, onSelect, enrollmentCount }) {
  return (
    <div className="w-80 shrink-0 self-start sticky top-24 flex flex-col gap-6">
      {isAdmin || !stats?.player ? (
        <div className="bg-emerald-950/20 border border-emerald-900/40 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-emerald-400 mb-2">Sessão Ativa</h2>
          <p className="text-xs text-gray-300">
            {isAdmin
              ? 'Você é administrador: pode criar e remover cursos.'
              : 'Você está logado e pronto para fazer cursos.'}
          </p>
        </div>
      ) : (
        <button
          onClick={() => onSelect('achievements')}
          className="text-left bg-yellow-950/20 hover:bg-yellow-950/30 border border-yellow-900/40 rounded-2xl p-5 shadow-xl transition"
        >
          <div className="flex items-center gap-2 mb-3">
            <LevelBadge level={stats.level.number} />
            <h2 className="text-sm font-bold text-yellow-400">{stats.level.title}</h2>
          </div>
          <LevelProgress level={stats.level} totalXp={stats.total_xp} />
          <p className="text-xs text-gray-300 mt-3">
            🔥 <StreakText streak={stats.streak} activeToday={stats.active_today} />
          </p>
        </button>
      )}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 shadow-xl">
        <h3 className="text-sm font-bold mb-3 text-gray-300">Navegação</h3>
        <div className="flex flex-col gap-2">
          <NavButton active={activeTab === 'courses'} onClick={() => onSelect('courses')}>
            Cursos Disponíveis
          </NavButton>
          {isAdmin && (
            <NavButton active={activeTab === 'createCourse'} onClick={() => onSelect('createCourse')}>
              Novo Curso
            </NavButton>
          )}
          <NavButton active={activeTab === 'enrollments'} onClick={() => onSelect('enrollments')}>
            Matrículas ({enrollmentCount})
          </NavButton>
          <NavButton active={activeTab === 'leaderboard'} onClick={() => onSelect('leaderboard')}>
            🏆 Placar
          </NavButton>
          {!isAdmin && (
            <NavButton active={activeTab === 'achievements'} onClick={() => onSelect('achievements')}>
              ⭐ Meu progresso
            </NavButton>
          )}
        </div>
      </div>
    </div>
  );
}

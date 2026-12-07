import { formatXp } from '../xp';
import { LevelBadge, LevelProgress, StreakText } from './gamification';

function Tile({ icon, label, value }) {
  return (
    <div className="bg-gray-950 border border-gray-800/80 rounded-xl p-4">
      <p className="text-xl mb-1">{icon}</p>
      <p className="text-lg font-bold text-white">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}

function BadgeCard({ badge }) {
  const percent = Math.round((badge.progress / badge.target) * 100);
  return (
    <div
      className={`rounded-xl border p-4 text-center transition ${
        badge.earned ? 'bg-yellow-950/20 border-yellow-800/60' : 'bg-gray-950 border-gray-800/80'
      }`}
    >
      <p className={`text-3xl mb-2 ${badge.earned ? '' : 'grayscale opacity-40'}`}>{badge.icon}</p>
      <p className={`text-sm font-bold ${badge.earned ? 'text-yellow-300' : 'text-gray-400'}`}>{badge.name}</p>
      <p className="text-xs text-gray-500 mb-3 min-h-[2rem]">{badge.description}</p>
      {badge.earned ? (
        <span className="text-[11px] font-semibold text-emerald-400">Conquistada ✓</span>
      ) : (
        <div>
          <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden mb-1">
            <div className="h-full bg-emerald-600" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-[11px] text-gray-500">
            {badge.progress} / {badge.target}
          </span>
        </div>
      )}
    </div>
  );
}

// "Meu progresso" tab: level, streak, totals and badges.
export default function Achievements({ stats, error, onRetry }) {
  if (error && !stats) {
    return (
      <div className="py-12 text-center">
        <p className="text-red-300 text-sm mb-4">{error}</p>
        <button onClick={onRetry} className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-5 py-2 rounded-lg text-sm transition">
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!stats) return <p className="text-gray-400 text-sm py-12 text-center">Carregando seu progresso...</p>;
  if (!stats.player) {
    return (
      <div className="py-12 text-center">
        <p className="text-4xl mb-3">🛡️</p>
        <p className="text-gray-300 font-semibold mb-1">Administradores não acumulam XP.</p>
        <p className="text-gray-500 text-sm">Entre com uma conta de aluno para ganhar XP, subir de nível e coletar conquistas.</p>
      </div>
    );
  }

  const { level } = stats;
  return (
    <div className="space-y-8">
      <section className="bg-gradient-to-br from-yellow-950/30 to-gray-950 border border-yellow-900/40 rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <LevelBadge level={level.number} className="text-sm px-2 py-1" />
          <div>
            <h2 className="text-xl font-bold text-white">{level.title}</h2>
            <p className="text-xs text-gray-400">{stats.name}</p>
          </div>
          {stats.rank > 0 && (
            <span className="ml-auto text-sm font-semibold text-gray-300">#{stats.rank} no placar geral</span>
          )}
        </div>
        <LevelProgress level={level} totalXp={stats.total_xp} />
        <p className="mt-4 text-sm text-gray-300">
          🔥 <StreakText streak={stats.streak} activeToday={stats.active_today} />
        </p>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile icon="✨" label="XP total" value={formatXp(stats.total_xp)} />
        <Tile icon="📅" label="XP nesta semana" value={formatXp(stats.week_xp)} />
        <Tile icon="📘" label="lições concluídas" value={formatXp(stats.lessons)} />
        <Tile icon="🎓" label="cursos concluídos" value={formatXp(stats.courses)} />
        <Tile icon="🔥" label="sequência atual (dias)" value={stats.streak} />
        <Tile icon="⚡" label="maior sequência (dias)" value={stats.longest_streak} />
        <Tile icon="🏆" label="posição na semana" value={stats.week_rank > 0 ? `#${stats.week_rank}` : '—'} />
        <Tile icon="🏅" label="conquistas" value={`${stats.badges_earned}/${stats.badges.length}`} />
      </section>

      <section>
        <h3 className="text-lg font-bold text-gray-100 mb-3">Conquistas</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {stats.badges.map((badge) => (
            <BadgeCard key={badge.id} badge={badge} />
          ))}
        </div>
      </section>
    </div>
  );
}

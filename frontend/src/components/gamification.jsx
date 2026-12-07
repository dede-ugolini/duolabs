import { formatXp } from '../xp';

// Level pill ("Nv. 3") used in the header, the leaderboard and the profile.
export function LevelBadge({ level, className = '' }) {
  return (
    <span
      className={`inline-flex items-center justify-center text-[11px] font-black text-gray-950 bg-gradient-to-br from-yellow-300 to-amber-500 rounded-md px-1.5 py-0.5 ${className}`}
    >
      Nv. {level}
    </span>
  );
}

// Progress toward the next level. `level` is the object from /me/stats.
export function LevelProgress({ level, totalXp }) {
  const percent = Math.min(100, Math.round((level?.progress ?? 0) * 100));
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-400 mb-1">
        <span>{formatXp(totalXp)} XP</span>
        <span>
          faltam {formatXp(level?.xp_to_next)} XP para o nível {(level?.number ?? 1) + 1}
        </span>
      </div>
      <div className="h-2.5 bg-gray-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-yellow-400 to-amber-500 transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function StreakText({ streak, activeToday }) {
  if (streak <= 0) return <>Sem sequência. Acerte uma lição hoje para começar!</>;
  const days = streak === 1 ? '1 dia seguido' : `${streak} dias seguidos`;
  return activeToday ? <>{days}. Sequência garantida hoje!</> : <>{days}. Estude hoje para não perder!</>;
}

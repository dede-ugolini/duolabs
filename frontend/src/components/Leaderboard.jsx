import { useEffect, useState } from 'react';
import { getLeaderboard } from '../api';
import { friendlyError } from '../errors';
import { formatXp } from '../xp';
import { LevelBadge } from './gamification';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

const PERIODS = [
  { id: 'week', label: 'Esta semana', hint: 'XP dos últimos 7 dias' },
  { id: 'all', label: 'Geral', hint: 'XP de todos os tempos' }
];

function Row({ entry, mine }) {
  const medal = MEDALS[entry.rank];
  return (
    <li
      className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition ${
        mine ? 'bg-emerald-950/40 border-emerald-700' : 'bg-gray-950 border-gray-800/80'
      }`}
    >
      <span className={`w-9 text-center shrink-0 ${medal ? 'text-2xl' : 'text-sm font-bold text-gray-500'}`}>
        {medal || entry.rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-white truncate">
          {entry.name}
          {mine && <span className="ml-2 text-xs font-medium text-emerald-400">(você)</span>}
        </p>
        <p className="text-xs text-gray-500 truncate">
          {entry.title} · {entry.courses === 1 ? '1 curso concluído' : `${entry.courses} cursos concluídos`}
          {entry.streak > 0 && ` · 🔥 ${entry.streak}`}
        </p>
      </div>
      <LevelBadge level={entry.level} />
      <span className="w-24 text-right text-sm font-bold text-yellow-400 shrink-0">{formatXp(entry.xp)} XP</span>
    </li>
  );
}

// "Placar" tab: top students by XP, weekly or all-time.
export default function Leaderboard({ token, currentUserId, isAdmin, onSessionExpired }) {
  const [period, setPeriod] = useState('week');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    getLeaderboard(token, period)
      .then((res) => active && setData(res))
      .catch((err) => {
        if (!active || onSessionExpired?.(err)) return;
        setError(friendlyError(err, 'Não foi possível carregar o placar.'));
      });
    return () => {
      active = false;
    };
  }, [token, period, reload]);

  const entries = data?.entries ?? [];
  const meInList = entries.some((e) => e.user_id === currentUserId);
  const hint = PERIODS.find((p) => p.id === period).hint;

  let body;
  if (error) {
    body = (
      <div className="py-12 text-center">
        <p className="text-red-300 text-sm mb-4">{error}</p>
        <button
          onClick={() => setReload((n) => n + 1)}
          className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-5 py-2 rounded-lg text-sm transition"
        >
          Tentar de novo
        </button>
      </div>
    );
  } else if (!data) {
    body = (
      <ul className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="h-14 bg-gray-950 border border-gray-800/80 rounded-xl animate-pulse" />
        ))}
      </ul>
    );
  } else if (entries.length === 0) {
    body = (
      <div className="py-12 text-center">
        <p className="text-4xl mb-3">🏁</p>
        <p className="text-gray-300 font-semibold mb-1">
          {period === 'week' ? 'Ninguém pontuou nesta semana ainda.' : 'Ninguém pontuou ainda.'}
        </p>
        <p className="text-gray-500 text-sm">Acerte uma lição e seja o primeiro do placar!</p>
      </div>
    );
  } else {
    body = (
      <>
        <ul className="space-y-2">
          {entries.map((entry) => (
            <Row key={entry.user_id} entry={entry} mine={entry.user_id === currentUserId} />
          ))}
        </ul>
        {data.me && !meInList && (
          <div className="mt-4">
            <p className="text-xs text-gray-500 text-center mb-2">⋯ sua posição</p>
            <ul>
              <Row entry={data.me} mine />
            </ul>
          </div>
        )}
        {!isAdmin && !data.me && (
          <p className="mt-4 text-center text-sm text-gray-400">
            Você ainda não pontuou {period === 'week' ? 'nesta semana' : ''}. Faça uma lição para entrar no placar!
          </p>
        )}
      </>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-1">
        <h2 className="text-xl font-bold text-gray-100">🏆 Placar</h2>
        <div className="flex bg-gray-950 border border-gray-800 rounded-lg p-1 gap-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`text-xs px-3 py-1.5 rounded-md font-semibold transition ${
                period === p.id ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-gray-500 mb-5">
        {hint}. Cada lição acertada vale XP e concluir o curso rende um bônus.
        {isAdmin && ' Administradores não entram no placar.'}
      </p>
      {body}
    </div>
  );
}

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getCourse, getProgress, submitAnswer } from '../api';
import { friendlyError } from '../errors';
import { navigate, routes } from '../router';
import { LESSON_XP, formatXp } from '../xp';

function flattenLessons(course) {
  const lessons = [];
  (course?.units || []).forEach((unit) => {
    (unit.tasks || []).forEach((task) => {
      (task.lessons || []).forEach((lesson) => {
        lessons.push({ ...lesson, unitTitle: unit.title, taskTitle: task.title });
      });
    });
  });
  return lessons;
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const primaryButton =
  'bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2 rounded-lg text-sm transition';

export default function CoursePlayer({ token, course, onClose, onProgressChange, onSessionExpired }) {
  const [lessons, setLessons] = useState([]);
  const [completed, setCompleted] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [selected, setSelected] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null); // null | 'correct' | 'wrong'
  const [message, setMessage] = useState('');
  const [gain, setGain] = useState(null); // XP of the last correct answer: { xp, bonus }
  const [sessionXp, setSessionXp] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const [courseData, progress] = await Promise.all([
          getCourse(course.ID),
          getProgress(token, course.ID)
        ]);
        const flat = flattenLessons(courseData);
        const doneIds = new Set(progress.completed_lesson_ids || []);
        const first = flat.findIndex((l) => !doneIds.has(l.ID));
        if (!active) return;
        setLessons(flat);
        setCompleted(doneIds);
        setIndex(first >= 0 ? first : 0);
        setDone(flat.length > 0 && first < 0);
      } catch (err) {
        if (!active || onSessionExpired?.(err)) return;
        setLoadError(friendlyError(err, 'Não foi possível carregar o curso.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [course.ID, token]);

  const lesson = lessons[index];
  const choices = useMemo(() => shuffle(lesson?.choices || []), [lesson?.ID]);
  const completedCount = lessons.filter((l) => completed.has(l.ID)).length;
  const percent = lessons.length > 0 ? (completedCount / lessons.length) * 100 : 0;
  const locked = result === 'correct' || submitting;

  const pickChoice = (choiceId) => {
    if (locked) return;
    setSelected(choiceId);
    setResult(null);
    setMessage('');
  };

  const submit = async () => {
    if (!selected || locked) return;
    setSubmitting(true);
    setMessage('');
    try {
      const data = await submitAnswer(token, lesson.ID, selected);
      if (data.correct) {
        setResult('correct');
        setCompleted((prev) => new Set(prev).add(lesson.ID));
        setGain({ xp: data.xp_gained ?? 0, bonus: data.course_completed ? data.course_xp : 0 });
        setSessionXp((total) => total + (data.xp_gained ?? 0));
        onProgressChange?.();
      } else {
        setResult('wrong');
      }
    } catch (err) {
      if (onSessionExpired?.(err)) return;
      setMessage(err.status === 403 ? 'Matricule-se neste curso para responder.' : friendlyError(err, 'Não foi possível enviar a resposta.'));
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    const nextIndex = lessons.findIndex((l, i) => i > index && !completed.has(l.ID));
    setResult(null);
    setSelected(null);
    setMessage('');
    setGain(null);
    if (nextIndex < 0) {
      setDone(true);
    } else {
      setIndex(nextIndex);
    }
  };

  // Keyboard: 1-4 picks a choice, Enter checks the answer or continues. The
  // ref keeps the listener on the latest handlers without re-subscribing.
  const keys = useRef({});
  keys.current = { choices, pickChoice, submit, next, result, active: !loading && !done && !loadError };
  useEffect(() => {
    const onKey = (e) => {
      const k = keys.current;
      if (!k.active || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= k.choices.length) {
        k.pickChoice(k.choices[n - 1].ID);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (k.result === 'correct') k.next();
        else k.submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading) {
    return (
      <div className="w-full min-h-[300px] flex items-center justify-center">
        <p className="text-gray-400 text-sm">Carregando curso...</p>
      </div>
    );
  }

  if (loadError || lessons.length === 0) {
    return (
      <div className="w-full py-12 text-center">
        <p className={`text-sm mb-4 ${loadError ? 'text-red-400' : 'text-gray-400'}`}>
          {loadError || 'Este curso ainda não tem lições.'}
        </p>
        <button onClick={onClose} className={primaryButton}>
          Voltar
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="w-full py-12 text-center">
        <h2 className="text-2xl font-bold text-emerald-400 mb-2">🎉 Curso concluído!</h2>
        <p className="text-yellow-400 font-bold text-3xl mb-1 animate-pop">
          ✨ {formatXp(lessons.length * LESSON_XP + course.xp)} XP
        </p>
        <p className="text-gray-400 text-sm mb-1">
          {lessons.length} lições × {LESSON_XP} XP + {formatXp(course.xp)} XP de bônus de conclusão
        </p>
        {sessionXp > 0 && (
          <p className="text-emerald-400 text-sm font-semibold mb-1">+{formatXp(sessionXp)} XP ganhos agora</p>
        )}
        <p className="text-gray-500 text-xs mb-6">Veja onde isso te coloca no placar.</p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => navigate(routes.leaderboard)}
            className="px-6 py-2 rounded-lg text-sm font-semibold text-yellow-300 bg-yellow-950/40 hover:bg-yellow-900/40 border border-yellow-900/60 transition"
          >
            🏆 Ver placar
          </button>
          <button onClick={onClose} className={primaryButton}>
            Escolher outro curso
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-4 mb-4">
        <button onClick={onClose} className="text-gray-400 hover:text-gray-200 text-sm font-medium transition">
          ← Voltar aos cursos
        </button>
        <h2 className="text-lg font-bold text-white truncate">{course.title}</h2>
        <span className="text-xs text-gray-500 whitespace-nowrap">
          {sessionXp > 0 && <span className="text-yellow-400 font-semibold mr-2">✨ +{formatXp(sessionXp)} XP</span>}
          {completedCount} de {lessons.length} lições
        </span>
      </div>

      <div className="h-2 bg-gray-800 rounded-full overflow-hidden mb-8">
        <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>

      <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">
        {lesson.unitTitle} · {lesson.taskTitle}
      </p>
      <p className="text-xl font-bold text-white mb-6">{lesson.question}</p>

      <div className="space-y-3 mb-6">
        {choices.map((choice, i) => {
          const isSelected = selected === choice.ID;
          let tone = 'border-gray-700 bg-gray-950 hover:border-gray-500';
          if (isSelected && result === 'wrong') tone = 'border-red-500 bg-red-950/40';
          else if (isSelected && result === 'correct') tone = 'border-emerald-500 bg-emerald-950/50';
          else if (isSelected) tone = 'border-emerald-500 bg-emerald-950/30';
          return (
            <button
              key={choice.ID}
              onClick={() => pickChoice(choice.ID)}
              disabled={locked}
              className={`w-full flex items-center gap-3 text-left px-4 py-3 rounded-lg border-2 text-gray-100 transition ${tone} ${
                locked && !isSelected ? 'opacity-50' : ''
              }`}
            >
              <span className="shrink-0 w-6 h-6 rounded-md border border-gray-700 text-xs text-gray-400 flex items-center justify-center">
                {i + 1}
              </span>
              <span>{choice.label}</span>
            </button>
          );
        })}
      </div>

      {result === 'correct' && (
        <div className="mb-4 p-3 bg-emerald-950/50 border border-emerald-900/50 rounded-lg text-emerald-400 font-semibold text-center">
          ✅ Correto!
          {gain?.xp > 0 && (
            <span key={lesson.ID} className="inline-block ml-3 text-yellow-400 animate-pop">
              +{gain.xp} XP
            </span>
          )}
          {gain?.bonus > 0 && (
            <p className="mt-1 text-sm text-yellow-300">
              🎓 Curso concluído! Bônus de {formatXp(gain.bonus)} XP incluído.
            </p>
          )}
        </div>
      )}
      {result === 'wrong' && (
        <div className="mb-4 p-3 bg-red-950/50 border border-red-900/50 rounded-lg text-red-400 font-semibold text-center">
          ❌ Resposta incorreta, tente novamente.
        </div>
      )}
      {message && (
        <div className="mb-4 p-3 bg-red-950/50 border border-red-900/50 rounded-lg text-red-400 text-sm text-center">
          {message}
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-gray-600">Atalhos: 1–{choices.length} escolhe · Enter confirma</span>
        {result === 'correct' ? (
          <button onClick={next} className={primaryButton}>
            {gain?.bonus > 0 ? 'Ver resultado 🎉' : 'Continuar'}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={!selected || submitting}
            className={`px-6 py-2 rounded-lg text-sm font-semibold transition ${
              selected && !submitting
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-gray-800 text-gray-500 cursor-not-allowed'
            }`}
          >
            {submitting ? 'Verificando...' : 'Verificar'}
          </button>
        )}
      </div>
    </div>
  );
}

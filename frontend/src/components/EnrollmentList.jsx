import { navigate, routes } from '../router';
import { courseTotalXp, formatXp } from '../xp';

// "Matrículas" tab. A student only sees (and can cancel) their own
// enrollments; the admin sees everyone's.
export default function EnrollmentList({ enrollments, courses, isAdmin, currentUserId, onRefresh, onContinue, onUnenroll }) {
  const courseOf = (courseId) => courses.find((c) => c.ID === courseId);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-gray-100">Matrículas Ativas</h2>
        <button onClick={onRefresh} className="bg-gray-800 hover:bg-gray-700 text-xs px-3 py-1.5 rounded-lg text-gray-300 transition">
          🔄 Atualizar
        </button>
      </div>

      {enrollments.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-gray-400 text-sm mb-4">Você ainda não está matriculado em nenhum curso.</p>
          <button
            onClick={() => navigate(routes.courses)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-5 py-2 rounded-lg text-sm transition"
          >
            Explorar cursos
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {enrollments.map((en) => {
            const course = courseOf(en.course_id);
            const playable = course && course.lesson_count !== 0;
            return (
              <div key={en.ID} className="bg-gray-950 border border-gray-800/80 rounded-xl p-4 flex justify-between items-center gap-4 hover:border-gray-700 transition">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{course?.title ?? 'Curso removido'}</p>
                  <p className="text-xs text-gray-500">
                    {course ? `${course.category} · ${course.lesson_count ?? 0} lições · até ${formatXp(courseTotalXp(course))} XP` : 'Este curso não está mais no catálogo.'}
                    {isAdmin && ` · usuário #${en.user_id}`}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {playable && en.user_id === currentUserId && (
                    <button
                      onClick={() => onContinue(en.course_id)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-3 py-1.5 rounded-lg font-semibold transition"
                    >
                      Continuar →
                    </button>
                  )}
                  <button
                    onClick={() => onUnenroll(en)}
                    className="bg-red-950/40 hover:bg-red-900/50 text-red-400 border border-red-900/60 text-xs px-3 py-1.5 rounded-lg transition"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

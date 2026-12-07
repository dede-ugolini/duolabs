import { LESSON_XP, courseTotalXp, formatXp } from '../xp';

const smallButton = 'text-xs px-3 py-1.5 rounded-lg font-semibold transition';

function CourseCard({ course, enrolled, enrolling, isAdmin, onPlay, onEnroll, onDelete }) {
  const lessons = course.lesson_count ?? 0;
  let action;
  if (enrolled && lessons === 0) {
    action = (
      <button disabled title="Este curso ainda não tem lições." className={`${smallButton} bg-gray-800 text-gray-500 cursor-not-allowed`}>
        Sem lições
      </button>
    );
  } else if (enrolled) {
    action = (
      <button onClick={() => onPlay(course)} className={`${smallButton} bg-emerald-600 hover:bg-emerald-500 text-white`}>
        Fazer curso →
      </button>
    );
  } else {
    action = (
      <button
        onClick={() => onEnroll(course)}
        disabled={enrolling}
        className={`${smallButton} bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-800 disabled:opacity-60 disabled:cursor-wait`}
      >
        {enrolling ? 'Matriculando...' : 'Matricular'}
      </button>
    );
  }

  return (
    <div className="bg-gray-950 border border-gray-800/80 rounded-xl p-5 flex flex-col justify-between hover:border-gray-700 hover:-translate-y-0.5 transition">
      <div>
        <div className="flex justify-between items-start mb-2">
          <span className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded uppercase font-bold tracking-wider">
            {course.category}
          </span>
          <span
            title={`${LESSON_XP} XP por lição + ${formatXp(course.xp)} XP de bônus ao concluir o curso`}
            className="text-xs text-yellow-500 font-semibold bg-yellow-950/40 border border-yellow-900/50 px-2 py-0.5 rounded"
          >
            ✨ até {formatXp(courseTotalXp(course))} XP
          </span>
        </div>
        <h3 className="text-lg font-bold text-white mb-1">{course.title}</h3>
        <p className="text-xs text-gray-400 mb-4 line-clamp-2">{course.description}</p>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-gray-900">
        <span className="text-xs text-gray-500">
          <span className="capitalize">Dificuldade: {course.difficulty}</span>
          {' · '}
          {lessons === 1 ? '1 lição' : `${lessons} lições`}
        </span>
        <div className="flex gap-2">
          {action}
          {isAdmin && (
            <button
              onClick={() => onDelete(course)}
              className={`${smallButton} bg-red-950/40 hover:bg-red-900/50 text-red-400 border border-red-900/60`}
            >
              Deletar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="bg-gray-950 border border-gray-800/80 rounded-xl p-5 animate-pulse">
      <div className="h-4 w-24 bg-gray-800 rounded mb-4" />
      <div className="h-5 w-2/3 bg-gray-800 rounded mb-2" />
      <div className="h-3 w-full bg-gray-800/70 rounded mb-1" />
      <div className="h-3 w-4/5 bg-gray-800/70 rounded mb-6" />
      <div className="h-7 w-28 bg-gray-800 rounded ml-auto" />
    </div>
  );
}

// "Cursos" tab: one card per course.
export default function CourseList({ courses, status, enrolledCourseIds, enrollingId, isAdmin, onRefresh, onPlay, onEnroll, onDelete }) {
  let body;
  if (status === 'loading' && courses.length === 0) {
    body = (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  } else if (status === 'error' && courses.length === 0) {
    body = (
      <div className="py-12 text-center">
        <p className="text-red-300 text-sm mb-4">Não foi possível carregar os cursos. Verifique sua conexão.</p>
        <button onClick={onRefresh} className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-5 py-2 rounded-lg text-sm transition">
          Tentar de novo
        </button>
      </div>
    );
  } else if (courses.length === 0) {
    body = <p className="text-gray-500 text-sm">Nenhum curso cadastrado ainda.</p>;
  } else {
    body = (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {courses.map((course) => (
          <CourseCard
            key={course.ID}
            course={course}
            enrolled={enrolledCourseIds.has(course.ID)}
            enrolling={enrollingId === course.ID}
            isAdmin={isAdmin}
            onPlay={onPlay}
            onEnroll={onEnroll}
            onDelete={onDelete}
          />
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-gray-100">Cursos</h2>
        <button onClick={onRefresh} className="bg-gray-800 hover:bg-gray-700 text-xs px-3 py-1.5 rounded-lg text-gray-300 transition">
          🔄 Atualizar
        </button>
      </div>
      {body}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api';
import { claimsFromToken, loadToken, saveToken, clearToken } from './auth';
import { friendlyError } from './errors';
import { navigate, routes, useHashRoute } from './router';
import { useFeedback } from './components/Feedback';
import AuthForm from './components/AuthForm';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import CourseList from './components/CourseList';
import EnrollmentList from './components/EnrollmentList';
import CoursePlayer from './components/CoursePlayer';
import CourseEditor from './components/CourseEditor';
import Leaderboard from './components/Leaderboard';
import Achievements from './components/Achievements';

const panelButton = 'bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2 rounded-lg text-sm transition';

// Shown on #/curso/:id when the course is gone or the student is not
// enrolled yet.
function PlayGate({ title, message, actionLabel, onAction, busy }) {
  return (
    <div className="w-full py-12 text-center animate-fade-in">
      <h2 className="text-xl font-bold text-white mb-2">{title}</h2>
      <p className="text-sm text-gray-400 mb-6">{message}</p>
      <div className="flex justify-center gap-3">
        <button onClick={() => navigate(routes.courses)} className="px-6 py-2 rounded-lg text-sm font-semibold text-gray-300 bg-gray-800 hover:bg-gray-700 transition">
          Voltar aos cursos
        </button>
        {onAction && (
          <button onClick={onAction} disabled={busy} className={`${panelButton} disabled:opacity-60`}>
            {busy ? 'Matriculando...' : actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { toast, confirm } = useFeedback();
  const route = useHashRoute();
  const [token, setToken] = useState(loadToken);
  const [courses, setCourses] = useState([]);
  const [coursesStatus, setCoursesStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [enrollments, setEnrollments] = useState([]);
  const [enrollingId, setEnrollingId] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState('');
  const lastLevel = useRef(null);

  // The claims only adapt the UI; the server is what enforces permissions.
  const claims = claimsFromToken(token);
  const isAdmin = claims.role === 'admin';
  const myEnrollments = enrollments.filter((en) => en.user_id === claims.user_id);
  const enrolledCourseIds = new Set(myEnrollments.map((en) => en.course_id));
  const visibleEnrollments = isAdmin ? enrollments : myEnrollments;

  const refreshCourses = useCallback(async () => {
    setCoursesStatus((s) => (s === 'ready' ? s : 'loading'));
    try {
      const data = await api.listCourses();
      setCourses(Array.isArray(data) ? data : []);
      setCoursesStatus('ready');
    } catch {
      setCoursesStatus('error');
    }
  }, []);

  const refreshEnrollments = useCallback(async () => {
    try {
      const data = await api.listEnrollments();
      setEnrollments(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(friendlyError(err, 'Não foi possível carregar as matrículas.'));
    }
  }, [toast]);

  // XP, level, streak and badges. Also announces a level up: it compares with
  // the level seen on the previous load.
  const refreshStats = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api.getMyStats(token);
      if (data.player) {
        const before = lastLevel.current;
        lastLevel.current = data.level.number;
        if (before !== null && data.level.number > before) {
          toast.success(`🎉 Nível ${data.level.number}! Você agora é ${data.level.title}.`);
        }
      }
      setStats(data);
      setStatsError('');
    } catch (err) {
      // A 401 is handled by the calls that carry the user's actions.
      setStatsError(friendlyError(err, 'Não foi possível carregar seu progresso.'));
    }
  }, [token, toast]);

  useEffect(() => {
    if (!token) return;
    refreshCourses();
    refreshEnrollments();
    refreshStats();
    // Runs on login; the refresh functions are stable.
  }, [token, refreshCourses, refreshEnrollments, refreshStats]);

  useEffect(() => {
    if (route.name === 'achievements') refreshStats();
  }, [route.name, refreshStats]);

  const handleLogin = (newToken, { isNew } = {}) => {
    saveToken(newToken);
    setToken(newToken);
    const name = claimsFromToken(newToken).name;
    toast.success(isNew ? `Conta criada! Bem-vindo, ${name}.` : `Bem-vindo de volta, ${name}!`);
  };

  const logout = () => {
    clearToken();
    setToken('');
    setEnrollments([]);
    setStats(null);
    lastLevel.current = null;
    navigate(routes.courses);
  };

  const handleLogout = () => {
    logout();
    toast.info('Você saiu da sua conta.');
  };

  // A 401 means the stored token is no longer accepted (expired, signed with
  // another secret, or from a reset database): send the user back to login
  // instead of failing every action. Returns true when it handled the error.
  const handleSessionExpired = (err) => {
    if (err?.status !== 401) return false;
    logout();
    toast.error('Sua sessão expirou. Entre novamente.');
    return true;
  };

  // Returns true when the course was created, so the editor can clear itself.
  const handleCreateCourse = async (payload) => {
    try {
      await api.createCourse(token, payload);
      toast.success('Curso criado com sucesso!');
      await refreshCourses();
      navigate(routes.courses);
      return true;
    } catch (err) {
      if (!handleSessionExpired(err)) toast.error(friendlyError(err, 'Não foi possível criar o curso.'));
      return false;
    }
  };

  const handleDeleteCourse = async (course) => {
    const ok = await confirm({
      title: 'Excluir curso?',
      message: `"${course.title}" sai do catálogo para todos os alunos.`,
      confirmLabel: 'Excluir',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteCourse(token, course.ID);
      toast.success('Curso excluído.');
      refreshCourses();
    } catch (err) {
      if (!handleSessionExpired(err)) toast.error(friendlyError(err, 'Não foi possível excluir o curso.'));
    }
  };

  // Enrolls and goes straight into the course.
  const handleEnroll = async (course) => {
    setEnrollingId(course.ID);
    try {
      await api.enroll(token, course.ID);
      await refreshEnrollments();
      toast.success('Matrícula feita! Bom estudo.');
      if (course.lesson_count !== 0) navigate(routes.play(course.ID));
    } catch (err) {
      if (err.status === 409) {
        await refreshEnrollments();
        navigate(routes.play(course.ID));
      } else if (!handleSessionExpired(err)) {
        toast.error(friendlyError(err, 'Não foi possível fazer a matrícula.'));
      }
    } finally {
      setEnrollingId(null);
    }
  };

  const handleUnenroll = async (enrollment) => {
    const title = courses.find((c) => c.ID === enrollment.course_id)?.title ?? 'este curso';
    const ok = await confirm({
      title: 'Cancelar matrícula?',
      message: `Você sai de "${title}". Seu progresso fica salvo caso volte a se matricular.`,
      confirmLabel: 'Cancelar matrícula',
      cancelLabel: 'Voltar',
      danger: true
    });
    if (!ok) return;
    try {
      await api.unenroll(token, enrollment.ID);
      toast.success('Matrícula cancelada.');
      refreshEnrollments();
    } catch (err) {
      if (!handleSessionExpired(err)) toast.error(friendlyError(err, 'Não foi possível cancelar a matrícula.'));
    }
  };

  if (!token) return <AuthForm onLogin={handleLogin} />;

  const renderPlay = () => {
    if (coursesStatus !== 'ready') {
      return <p className="text-gray-400 text-sm py-12 text-center">Carregando curso...</p>;
    }
    const course = courses.find((c) => c.ID === route.courseId);
    if (!course) {
      return <PlayGate title="Curso não encontrado" message="Ele pode ter sido removido do catálogo." />;
    }
    if (!enrolledCourseIds.has(course.ID)) {
      return (
        <PlayGate
          title={course.title}
          message="Você ainda não está matriculado neste curso."
          actionLabel="Matricular e começar"
          busy={enrollingId === course.ID}
          onAction={() => handleEnroll(course)}
        />
      );
    }
    return (
      <CoursePlayer
        key={course.ID}
        token={token}
        course={course}
        onClose={() => navigate(routes.courses)}
        onProgressChange={() => {
          refreshEnrollments();
          refreshStats();
        }}
        onSessionExpired={handleSessionExpired}
      />
    );
  };

  const activeTab = route.name === 'createCourse' && !isAdmin ? 'courses' : route.name;

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col font-sans">
      <Header isAdmin={isAdmin} name={claims.name} stats={stats} onLogout={handleLogout} />

      <div className="flex flex-1 max-w-7xl w-full mx-auto p-6 gap-6">
        <Sidebar
          isAdmin={isAdmin}
          stats={stats}
          activeTab={activeTab === 'play' ? 'courses' : activeTab}
          onSelect={(tab) => navigate(routes[tab])}
          enrollmentCount={visibleEnrollments.length}
        />

        <main key={activeTab === 'play' ? `play-${route.courseId}` : activeTab} className="flex-1 min-w-0 bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl animate-fade-in">
          {activeTab === 'courses' && (
            <CourseList
              courses={courses}
              status={coursesStatus}
              enrolledCourseIds={enrolledCourseIds}
              enrollingId={enrollingId}
              isAdmin={isAdmin}
              onRefresh={refreshCourses}
              onPlay={(course) => navigate(routes.play(course.ID))}
              onEnroll={handleEnroll}
              onDelete={handleDeleteCourse}
            />
          )}

          {activeTab === 'createCourse' && <CourseEditor onSubmit={handleCreateCourse} />}

          {activeTab === 'play' && renderPlay()}

          {activeTab === 'leaderboard' && (
            <Leaderboard
              token={token}
              currentUserId={claims.user_id}
              isAdmin={isAdmin}
              onSessionExpired={handleSessionExpired}
            />
          )}

          {activeTab === 'achievements' && (
            <Achievements stats={stats} error={statsError} onRetry={refreshStats} />
          )}

          {activeTab === 'enrollments' && (
            <EnrollmentList
              enrollments={visibleEnrollments}
              courses={courses}
              isAdmin={isAdmin}
              currentUserId={claims.user_id}
              onRefresh={refreshEnrollments}
              onContinue={(courseId) => navigate(routes.play(courseId))}
              onUnenroll={handleUnenroll}
            />
          )}
        </main>
      </div>
    </div>
  );
}

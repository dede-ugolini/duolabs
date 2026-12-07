import { useEffect, useState } from 'react';

// Hash routes keep the browser back/forward buttons and reloads working
// without a server-side router (the Go server and Vercel serve one index.html).
export const routes = {
  courses: '#/cursos',
  enrollments: '#/matriculas',
  createCourse: '#/novo-curso',
  leaderboard: '#/placar',
  achievements: '#/conquistas',
  play: (courseId) => `#/curso/${courseId}`
};

export function parseRoute(hash) {
  const [page, id] = hash.replace(/^#\/?/, '').split('/');
  switch (page) {
    case 'matriculas':
      return { name: 'enrollments' };
    case 'novo-curso':
      return { name: 'createCourse' };
    case 'placar':
      return { name: 'leaderboard' };
    case 'conquistas':
      return { name: 'achievements' };
    case 'curso': {
      const courseId = Number(id);
      return Number.isInteger(courseId) && courseId > 0 ? { name: 'play', courseId } : { name: 'courses' };
    }
    default:
      return { name: 'courses' };
  }
}

export function navigate(hash) {
  if (window.location.hash !== hash) window.location.hash = hash;
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

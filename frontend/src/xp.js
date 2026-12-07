// XP rules mirrored from the Go side (game/game.go): the server is the source
// of truth for what a student actually earns; these only label what a course
// is worth before it is started.
export const LESSON_XP = 20;

// Everything a course can pay: XP per lesson plus the completion bonus.
export const courseTotalXp = (course) => (course.lesson_count ?? 0) * LESSON_XP + (course.xp ?? 0);

export const formatXp = (n) => (n ?? 0).toLocaleString('pt-BR');

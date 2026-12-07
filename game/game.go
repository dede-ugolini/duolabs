// Package game turns raw lesson completions into XP, levels, streaks, badges
// and rankings. It is pure (no database, no HTTP): the store loads an
// Activity and everything else is derived from it, so XP can never drift out
// of sync with the progress the students actually made.
package game

import (
	"sort"
	"time"
)

// LessonXP is what a student earns the first time a lesson is answered
// correctly. Finishing a whole course adds the course's own XP on top.
const LessonXP = 20

// WeekWindow is how far back the weekly ranking looks.
const WeekWindow = 7 * 24 * time.Hour

// Completion is one lesson a student answered correctly (the first time).
type Completion struct {
	UserID   uint
	CourseID uint
	At       time.Time
}

// CourseInfo is what a course is worth: how many lessons finish it and the
// bonus XP for doing so.
type CourseInfo struct {
	Lessons int
	Xp      int
}

// Activity is everything the calculations need.
type Activity struct {
	Completions []Completion
	Courses     map[uint]CourseInfo
}

// Summary is one student's totals.
type Summary struct {
	UserID        uint
	TotalXP       int
	WeekXP        int
	Lessons       int
	Courses       int
	Streak        int // consecutive days with a correct answer, ending today or yesterday
	LongestStreak int
	ActiveToday   bool
}

// Level describes where an XP total sits on the level ladder.
type Level struct {
	Number      int     `json:"number"`
	Title       string  `json:"title"`
	XpIntoLevel int     `json:"xp_into_level"`
	XpForLevel  int     `json:"xp_for_level"`
	XpToNext    int     `json:"xp_to_next"`
	Progress    float64 `json:"progress"`
}

// LevelStart is the total XP needed to reach a level: 0, 200, 600, 1200...
func LevelStart(level int) int {
	if level <= 1 {
		return 0
	}
	return 100 * level * (level - 1)
}

var levelTitles = []struct {
	from  int
	title string
}{
	{1, "Novato"},
	{2, "Aprendiz"},
	{3, "Estudante"},
	{5, "Dedicado"},
	{7, "Especialista"},
	{10, "Mestre"},
	{15, "Lenda"},
}

// TitleFor is the rank title shown next to a level.
func TitleFor(level int) string {
	title := levelTitles[0].title
	for _, t := range levelTitles {
		if level >= t.from {
			title = t.title
		}
	}
	return title
}

// LevelFor places an XP total on the ladder.
func LevelFor(xp int) Level {
	if xp < 0 {
		xp = 0
	}
	n := 1
	for LevelStart(n+1) <= xp {
		n++
	}
	start, next := LevelStart(n), LevelStart(n+1)
	return Level{
		Number:      n,
		Title:       TitleFor(n),
		XpIntoLevel: xp - start,
		XpForLevel:  next - start,
		XpToNext:    next - xp,
		Progress:    float64(xp-start) / float64(next-start),
	}
}

// Summarize computes every student's totals. loc decides where a "day" starts
// for the streak (a student answering at 22h should not lose it to UTC).
func Summarize(a Activity, now time.Time, loc *time.Location) map[uint]Summary {
	if loc == nil {
		loc = time.UTC
	}
	since := now.Add(-WeekWindow)
	today := dayNumber(now, loc)

	type perCourse struct {
		count int
		last  time.Time
	}
	courses := map[uint]map[uint]*perCourse{}
	days := map[uint]map[int]bool{}
	out := map[uint]Summary{}

	for _, c := range a.Completions {
		if _, live := a.Courses[c.CourseID]; !live {
			continue
		}
		s := out[c.UserID]
		s.UserID = c.UserID
		s.Lessons++
		s.TotalXP += LessonXP
		if !c.At.Before(since) {
			s.WeekXP += LessonXP
		}
		out[c.UserID] = s

		if courses[c.UserID] == nil {
			courses[c.UserID] = map[uint]*perCourse{}
			days[c.UserID] = map[int]bool{}
		}
		pc := courses[c.UserID][c.CourseID]
		if pc == nil {
			pc = &perCourse{}
			courses[c.UserID][c.CourseID] = pc
		}
		pc.count++
		if c.At.After(pc.last) {
			pc.last = c.At
		}
		days[c.UserID][dayNumber(c.At, loc)] = true
	}

	for userID, byCourse := range courses {
		s := out[userID]
		for courseID, pc := range byCourse {
			info := a.Courses[courseID]
			if info.Lessons > 0 && pc.count >= info.Lessons {
				s.Courses++
				s.TotalXP += info.Xp
				if !pc.last.Before(since) {
					s.WeekXP += info.Xp
				}
			}
		}
		s.Streak, s.LongestStreak = streaks(days[userID], today)
		s.ActiveToday = days[userID][today]
		out[userID] = s
	}
	return out
}

// dayNumber counts calendar days (in loc) since the Unix epoch.
func dayNumber(t time.Time, loc *time.Location) int {
	y, m, d := t.In(loc).Date()
	return int(time.Date(y, m, d, 0, 0, 0, 0, time.UTC).Unix() / 86400)
}

// streaks returns the current streak (still alive when the last active day is
// today or yesterday) and the longest one ever.
func streaks(days map[int]bool, today int) (current, longest int) {
	if len(days) == 0 {
		return 0, 0
	}
	list := make([]int, 0, len(days))
	for d := range days {
		list = append(list, d)
	}
	sort.Ints(list)
	run := 0
	for i, d := range list {
		if i > 0 && d == list[i-1]+1 {
			run++
		} else {
			run = 1
		}
		if run > longest {
			longest = run
		}
	}
	// run now holds the length of the run that ends at the latest day.
	if last := list[len(list)-1]; last == today || last == today-1 {
		current = run
	}
	return current, longest
}

// Entry is one row of the leaderboard.
type Entry struct {
	Rank    int    `json:"rank"`
	UserID  uint   `json:"user_id"`
	Name    string `json:"name"`
	Xp      int    `json:"xp"`
	Level   int    `json:"level"`
	Title   string `json:"title"`
	Courses int    `json:"courses"`
	Lessons int    `json:"lessons"`
	Streak  int    `json:"streak"`
}

// Leaderboard ranks the students that have XP in the chosen period. Equal XP
// shares a rank (1, 1, 3...). players maps user id to display name and decides
// who may appear (admins are left out).
func Leaderboard(sums map[uint]Summary, players map[uint]string, weekly bool) []Entry {
	entries := make([]Entry, 0, len(sums))
	for id, s := range sums {
		name, ok := players[id]
		if !ok {
			continue
		}
		xp := s.TotalXP
		if weekly {
			xp = s.WeekXP
		}
		if xp <= 0 {
			continue
		}
		lvl := LevelFor(s.TotalXP)
		entries = append(entries, Entry{
			UserID: id, Name: name, Xp: xp, Level: lvl.Number, Title: lvl.Title,
			Courses: s.Courses, Lessons: s.Lessons, Streak: s.Streak,
		})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].Xp != entries[j].Xp {
			return entries[i].Xp > entries[j].Xp
		}
		if entries[i].Name != entries[j].Name {
			return entries[i].Name < entries[j].Name
		}
		return entries[i].UserID < entries[j].UserID
	})
	for i := range entries {
		if i > 0 && entries[i].Xp == entries[i-1].Xp {
			entries[i].Rank = entries[i-1].Rank
		} else {
			entries[i].Rank = i + 1
		}
	}
	return entries
}

// Badge is an achievement. Progress is capped at Target.
type Badge struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	Target      int    `json:"target"`
	Progress    int    `json:"progress"`
	Earned      bool   `json:"earned"`
}

// Badges evaluates every achievement for a student. allTimeRank is the
// student's place on the all-time leaderboard (0 when unranked).
func Badges(s Summary, allTimeRank int) []Badge {
	level := LevelFor(s.TotalXP).Number
	podium := 0
	if allTimeRank >= 1 && allTimeRank <= 3 {
		podium = 1
	}
	defs := []Badge{
		{ID: "first_lesson", Name: "Primeiro passo", Description: "Acerte sua primeira lição", Icon: "🌱", Target: 1, Progress: s.Lessons},
		{ID: "lessons_10", Name: "Pegando o ritmo", Description: "Conclua 10 lições", Icon: "📘", Target: 10, Progress: s.Lessons},
		{ID: "lessons_50", Name: "Maratonista", Description: "Conclua 50 lições", Icon: "🏃", Target: 50, Progress: s.Lessons},
		{ID: "lessons_100", Name: "Centurião", Description: "Conclua 100 lições", Icon: "🏛️", Target: 100, Progress: s.Lessons},
		{ID: "course_1", Name: "Formado!", Description: "Conclua seu primeiro curso", Icon: "🎓", Target: 1, Progress: s.Courses},
		{ID: "course_3", Name: "Colecionador", Description: "Conclua 3 cursos", Icon: "📚", Target: 3, Progress: s.Courses},
		{ID: "course_5", Name: "Veterano", Description: "Conclua 5 cursos", Icon: "🏆", Target: 5, Progress: s.Courses},
		{ID: "streak_3", Name: "Pegando fogo", Description: "Estude 3 dias seguidos", Icon: "🔥", Target: 3, Progress: s.LongestStreak},
		{ID: "streak_7", Name: "Semana perfeita", Description: "Estude 7 dias seguidos", Icon: "⚡", Target: 7, Progress: s.LongestStreak},
		{ID: "streak_30", Name: "Imparável", Description: "Estude 30 dias seguidos", Icon: "💎", Target: 30, Progress: s.LongestStreak},
		{ID: "level_5", Name: "Dedicado", Description: "Chegue ao nível 5", Icon: "⭐", Target: 5, Progress: level},
		{ID: "level_10", Name: "Mestre", Description: "Chegue ao nível 10", Icon: "👑", Target: 10, Progress: level},
		{ID: "podium", Name: "No pódio", Description: "Fique no top 3 do placar geral", Icon: "🥇", Target: 1, Progress: podium},
	}
	for i := range defs {
		if defs[i].Progress >= defs[i].Target {
			defs[i].Progress = defs[i].Target
			defs[i].Earned = true
		}
	}
	return defs
}

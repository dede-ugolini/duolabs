package game

import (
	"testing"
	"time"
)

var utc = time.UTC

func day(y int, m time.Month, d, h int) time.Time { return time.Date(y, m, d, h, 0, 0, 0, utc) }

func TestLevelFor(t *testing.T) {
	cases := []struct{ xp, level int }{{0, 1}, {199, 1}, {200, 2}, {599, 2}, {600, 3}, {2000, 5}, {9000, 10}, {-5, 1}}
	for _, c := range cases {
		if got := LevelFor(c.xp).Number; got != c.level {
			t.Errorf("LevelFor(%d) = %d, want %d", c.xp, got, c.level)
		}
	}
	l := LevelFor(350)
	if l.Number != 2 || l.XpIntoLevel != 150 || l.XpForLevel != 400 || l.XpToNext != 250 || l.Title != "Aprendiz" {
		t.Errorf("LevelFor(350) = %+v", l)
	}
	if TitleFor(4) != "Estudante" || TitleFor(5) != "Dedicado" || TitleFor(20) != "Lenda" {
		t.Error("unexpected titles")
	}
}

func TestSummarize_XPAndCourseBonus(t *testing.T) {
	now := day(2026, 12, 1, 12)
	a := Activity{
		Courses: map[uint]CourseInfo{1: {Lessons: 2, Xp: 500}, 2: {Lessons: 3, Xp: 100}},
		Completions: []Completion{
			{UserID: 7, CourseID: 1, At: now.Add(-30 * 24 * time.Hour)},
			{UserID: 7, CourseID: 1, At: now.Add(-2 * time.Hour)}, // completes course 1 this week
			{UserID: 7, CourseID: 2, At: now.Add(-time.Hour)},     // 1 of 3
			{UserID: 7, CourseID: 99, At: now},                    // deleted course: ignored
		},
	}
	s := Summarize(a, now, utc)[7]
	if s.Lessons != 3 || s.Courses != 1 {
		t.Fatalf("lessons/courses = %d/%d", s.Lessons, s.Courses)
	}
	if want := 3*LessonXP + 500; s.TotalXP != want {
		t.Errorf("TotalXP = %d, want %d", s.TotalXP, want)
	}
	// Week: the 2 recent lessons + the course bonus (completed this week).
	if want := 2*LessonXP + 500; s.WeekXP != want {
		t.Errorf("WeekXP = %d, want %d", s.WeekXP, want)
	}
}

func TestSummarize_OldCourseBonusIsNotWeekly(t *testing.T) {
	now := day(2026, 12, 1, 12)
	a := Activity{
		Courses:     map[uint]CourseInfo{1: {Lessons: 1, Xp: 500}},
		Completions: []Completion{{UserID: 1, CourseID: 1, At: now.Add(-20 * 24 * time.Hour)}},
	}
	s := Summarize(a, now, utc)[1]
	if s.TotalXP != LessonXP+500 || s.WeekXP != 0 {
		t.Errorf("got total %d week %d", s.TotalXP, s.WeekXP)
	}
}

func TestStreaks(t *testing.T) {
	today := 100
	mk := func(ds ...int) map[int]bool {
		m := map[int]bool{}
		for _, d := range ds {
			m[d] = true
		}
		return m
	}
	cases := []struct {
		name         string
		days         map[int]bool
		cur, longest int
	}{
		{"none", mk(), 0, 0},
		{"only today", mk(100), 1, 1},
		{"alive through yesterday", mk(98, 99), 2, 2},
		{"broken", mk(90, 91, 92, 93, 97), 0, 4},
		{"current shorter than longest", mk(80, 81, 82, 83, 84, 99, 100), 2, 5},
		{"gap inside", mk(98, 100), 1, 1},
	}
	for _, c := range cases {
		cur, longest := streaks(c.days, today)
		if cur != c.cur || longest != c.longest {
			t.Errorf("%s: got %d/%d, want %d/%d", c.name, cur, longest, c.cur, c.longest)
		}
	}
}

func TestSummarize_StreakUsesTimezone(t *testing.T) {
	brt := time.FixedZone("BRT", -3*3600)
	// 23:00 BRT on Nov 30 and 02:00 BRT on Dec 1 are 02:00 and 05:00 UTC on Dec 1:
	// the same UTC day, but two different days for the student.
	a := Activity{
		Courses: map[uint]CourseInfo{1: {Lessons: 5, Xp: 10}},
		Completions: []Completion{
			{UserID: 1, CourseID: 1, At: time.Date(2026, 12, 1, 2, 0, 0, 0, utc)},
			{UserID: 1, CourseID: 1, At: time.Date(2026, 12, 1, 5, 0, 0, 0, utc)},
		},
	}
	now := time.Date(2026, 12, 1, 15, 0, 0, 0, utc)
	if s := Summarize(a, now, utc)[1]; s.Streak != 1 {
		t.Errorf("utc streak = %d, want 1", s.Streak)
	}
	if s := Summarize(a, now, brt)[1]; s.Streak != 2 || !s.ActiveToday {
		t.Errorf("brt streak = %d active=%v, want 2/true", s.Streak, s.ActiveToday)
	}
}

func TestLeaderboard_RanksTiesAndFilters(t *testing.T) {
	sums := map[uint]Summary{
		1: {UserID: 1, TotalXP: 300, WeekXP: 0},
		2: {UserID: 2, TotalXP: 500, WeekXP: 40},
		3: {UserID: 3, TotalXP: 300, WeekXP: 40},
		4: {UserID: 4, TotalXP: 900}, // admin: not a player
		5: {UserID: 5, TotalXP: 0},   // no XP: hidden
		6: {UserID: 6, TotalXP: 100, WeekXP: 100},
	}
	players := map[uint]string{1: "ana", 2: "bia", 3: "caio", 5: "edu", 6: "fabi"}

	all := Leaderboard(sums, players, false)
	wantAll := []struct {
		id   uint
		rank int
	}{{2, 1}, {1, 2}, {3, 2}, {6, 4}}
	if len(all) != len(wantAll) {
		t.Fatalf("all-time has %d entries: %+v", len(all), all)
	}
	for i, w := range wantAll {
		if all[i].UserID != w.id || all[i].Rank != w.rank {
			t.Errorf("all[%d] = user %d rank %d, want user %d rank %d", i, all[i].UserID, all[i].Rank, w.id, w.rank)
		}
	}

	week := Leaderboard(sums, players, true)
	if len(week) != 3 || week[0].UserID != 6 || week[1].UserID != 2 || week[1].Rank != 2 || week[2].Rank != 2 {
		t.Errorf("weekly = %+v", week)
	}
}

func TestBadges(t *testing.T) {
	byID := func(bs []Badge) map[string]Badge {
		m := map[string]Badge{}
		for _, b := range bs {
			m[b.ID] = b
		}
		return m
	}
	b := byID(Badges(Summary{Lessons: 12, Courses: 1, LongestStreak: 4, TotalXP: 700}, 2))
	for _, id := range []string{"first_lesson", "lessons_10", "course_1", "streak_3", "podium"} {
		if !b[id].Earned {
			t.Errorf("%s should be earned", id)
		}
	}
	for _, id := range []string{"lessons_50", "course_3", "streak_7", "level_5"} {
		if b[id].Earned {
			t.Errorf("%s should not be earned", id)
		}
	}
	if b["lessons_50"].Progress != 12 || b["streak_7"].Progress != 4 {
		t.Errorf("progress not reported: %+v %+v", b["lessons_50"], b["streak_7"])
	}
	if b["lessons_10"].Progress != 10 {
		t.Errorf("progress must be capped at target, got %d", b["lessons_10"].Progress)
	}
	if byID(Badges(Summary{}, 0))["podium"].Earned {
		t.Error("unranked student has no podium badge")
	}
}

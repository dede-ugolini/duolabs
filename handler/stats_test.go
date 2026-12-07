package handler_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"duolabs/game"
	"duolabs/handler"
	"duolabs/model"
	"duolabs/store"
)

func (e *progressEnv) answerResult(t *testing.T, userID uint, lessonIdx int, correct bool) model.AnswerResult {
	t.Helper()
	body, _ := json.Marshal(map[string]uint{"choice_id": e.choice(lessonIdx, correct)})
	id := strconv.Itoa(int(e.lesson(lessonIdx).ID))
	req := httptest.NewRequest(http.MethodPost, "/lessons/"+id+"/answer", bytes.NewReader(body))
	req.SetPathValue("id", id)
	req.Header.Set("Authorization", "Bearer "+generateToken(t, userID, "u"))
	w := httptest.NewRecorder()
	handler.AuthMiddleware(e.progress.Answer)(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("answer: expected 200, got %d", w.Code)
	}
	var res model.AnswerResult
	_ = json.NewDecoder(w.Body).Decode(&res)
	return res
}

func (e *progressEnv) makeUser(t *testing.T, name, role string) model.User {
	t.Helper()
	u := model.User{Name: name, Password: "x", Role: role}
	if err := e.db.Create(&u).Error; err != nil {
		t.Fatal(err)
	}
	e.enrollUser(t, u.ID)
	return u
}

func (e *progressEnv) stats() *handler.StatsHandler {
	return handler.NewStatsHandler(store.NewSQLiteStatsStore(e.db))
}

func (e *progressEnv) me(t *testing.T, userID uint, query string) map[string]any {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, "/me/stats"+query, nil)
	req.Header.Set("Authorization", "Bearer "+generateToken(t, userID, "u"))
	w := httptest.NewRecorder()
	handler.AuthMiddleware(e.stats().Me)(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("me/stats: expected 200, got %d", w.Code)
	}
	var out map[string]any
	_ = json.NewDecoder(w.Body).Decode(&out)
	return out
}

type boardResponse struct {
	Period  string       `json:"period"`
	Entries []game.Entry `json:"entries"`
	Total   int          `json:"total"`
	Me      *game.Entry  `json:"me"`
}

func (e *progressEnv) board(t *testing.T, userID uint, query string) boardResponse {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, "/leaderboard"+query, nil)
	req.Header.Set("Authorization", "Bearer "+generateToken(t, userID, "u"))
	w := httptest.NewRecorder()
	handler.AuthMiddleware(e.stats().Leaderboard)(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("leaderboard: expected 200, got %d", w.Code)
	}
	var out boardResponse
	_ = json.NewDecoder(w.Body).Decode(&out)
	return out
}

func TestAnswer_PaysXPOnlyOnFirstCorrect(t *testing.T) {
	e := newProgressEnv(t)
	u := e.makeUser(t, "ana", model.RoleUser)

	if r := e.answerResult(t, u.ID, 0, false); r.Correct || r.XpGained != 0 {
		t.Fatalf("wrong answer pays nothing: %+v", r)
	}
	if r := e.answerResult(t, u.ID, 0, true); !r.Correct || r.XpGained != game.LessonXP || r.CourseCompleted {
		t.Fatalf("first correct pays the lesson XP: %+v", r)
	}
	if r := e.answerResult(t, u.ID, 0, true); !r.Correct || r.XpGained != 0 {
		t.Fatalf("repeating a correct lesson pays nothing: %+v", r)
	}
	r := e.answerResult(t, u.ID, 1, true)
	if !r.CourseCompleted || r.CourseXp != 200 || r.XpGained != game.LessonXP+200 {
		t.Fatalf("last lesson adds the course bonus: %+v", r)
	}
	if got := e.me(t, u.ID, "")["total_xp"]; got != float64(2*game.LessonXP+200) {
		t.Fatalf("total_xp = %v", got)
	}
}

func TestStats_MeAndLeaderboard(t *testing.T) {
	e := newProgressEnv(t)
	ana := e.makeUser(t, "ana", model.RoleUser)
	bia := e.makeUser(t, "bia", model.RoleUser)
	admin := e.makeUser(t, "root", model.RoleAdmin)
	e.makeUser(t, "zero", model.RoleUser)

	e.answerResult(t, ana.ID, 0, true)
	e.answerResult(t, ana.ID, 1, true) // completes the course
	e.answerResult(t, bia.ID, 0, true)
	e.answerResult(t, admin.ID, 0, true)

	me := e.me(t, ana.ID, "?tz=-180")
	if me["player"] != true || me["rank"] != float64(1) || me["courses"] != float64(1) || me["streak"] != float64(1) {
		t.Fatalf("ana stats: %+v", me)
	}
	if me["badges_earned"].(float64) < 3 { // first lesson, first course, podium
		t.Fatalf("expected badges for ana: %+v", me["badges_earned"])
	}
	if got := e.me(t, bia.ID, "")["rank"]; got != float64(2) {
		t.Fatalf("bia rank = %v", got)
	}
	if adminStats := e.me(t, admin.ID, ""); adminStats["player"] != false || adminStats["rank"] != float64(0) {
		t.Fatalf("admin must not be ranked: %+v", adminStats)
	}

	for _, q := range []string{"", "?period=all", "?period=week", "?period=bogus"} {
		b := e.board(t, bia.ID, q)
		if b.Total != 2 || len(b.Entries) != 2 || b.Entries[0].Name != "ana" || b.Entries[1].Name != "bia" {
			t.Fatalf("board%s: %+v", q, b)
		}
		if b.Me == nil || b.Me.Name != "bia" || b.Me.Rank != 2 {
			t.Fatalf("board%s: me = %+v", q, b.Me)
		}
	}
	if b := e.board(t, admin.ID, ""); b.Me != nil {
		t.Fatalf("admin has no row: %+v", b.Me)
	}
}

func TestStats_LegacyAnswerWithoutCorrectAtStillCounts(t *testing.T) {
	e := newProgressEnv(t)
	u := e.makeUser(t, "ana", model.RoleUser)
	e.answerResult(t, u.ID, 0, true)
	if err := e.db.Model(&model.Answer{}).Where("user_id = ?", u.ID).Update("correct_at", nil).Error; err != nil {
		t.Fatal(err)
	}
	b := e.board(t, u.ID, "?period=week")
	if len(b.Entries) != 1 || b.Entries[0].Xp != game.LessonXP {
		t.Fatalf("legacy row should count via updated_at: %+v", b)
	}
}

func TestStats_RequireAuth(t *testing.T) {
	e := newProgressEnv(t)
	for name, h := range map[string]http.HandlerFunc{"me": e.stats().Me, "board": e.stats().Leaderboard} {
		w := httptest.NewRecorder()
		handler.AuthMiddleware(h)(w, httptest.NewRequest(http.MethodGet, "/x", nil))
		if w.Code != http.StatusUnauthorized {
			t.Errorf("%s: expected 401, got %d", name, w.Code)
		}
	}
}

func TestStats_DeletedCourseStopsCounting(t *testing.T) {
	e := newProgressEnv(t)
	u := e.makeUser(t, "ana", model.RoleUser)
	e.answerResult(t, u.ID, 0, true)
	if err := e.db.Delete(&model.Course{}, e.course.ID).Error; err != nil {
		t.Fatal(err)
	}
	if b := e.board(t, u.ID, ""); b.Total != 0 {
		t.Fatalf("XP from a deleted course must not count: %+v", b)
	}
}

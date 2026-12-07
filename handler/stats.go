package handler

import (
	"net/http"
	"strconv"
	"time"

	"duolabs/game"
	"duolabs/store"
)

const leaderboardLimit = 20

type StatsHandler struct {
	store store.StatsStore
}

func NewStatsHandler(s store.StatsStore) *StatsHandler {
	return &StatsHandler{store: s}
}

// requestLocation reads ?tz=<minutes east of UTC> (the browser sends
// -getTimezoneOffset()) so streak days follow the student's clock.
func requestLocation(r *http.Request) *time.Location {
	minutes, err := strconv.Atoi(r.URL.Query().Get("tz"))
	if err != nil || minutes < -14*60 || minutes > 14*60 {
		return time.UTC
	}
	return time.FixedZone("client", minutes*60)
}

type userStats struct {
	UserID        uint         `json:"user_id"`
	Name          string       `json:"name"`
	Player        bool         `json:"player"` // false for admins: they do not take part in the ranking
	TotalXP       int          `json:"total_xp"`
	WeekXP        int          `json:"week_xp"`
	Level         game.Level   `json:"level"`
	Lessons       int          `json:"lessons"`
	Courses       int          `json:"courses"`
	Streak        int          `json:"streak"`
	LongestStreak int          `json:"longest_streak"`
	ActiveToday   bool         `json:"active_today"`
	Rank          int          `json:"rank"`
	WeekRank      int          `json:"week_rank"`
	Badges        []game.Badge `json:"badges"`
	BadgesEarned  int          `json:"badges_earned"`
}

func rankOf(entries []game.Entry, userID uint) int {
	for _, e := range entries {
		if e.UserID == userID {
			return e.Rank
		}
	}
	return 0
}

// Me returns the caller's XP, level, streak, rank and badges.
func (h *StatsHandler) Me(w http.ResponseWriter, r *http.Request) {
	userID, ok := currentUser(w, r)
	if !ok {
		return
	}
	data, err := h.store.Load()
	if err != nil {
		internalError(w, err)
		return
	}
	sums := game.Summarize(data.Activity, time.Now(), requestLocation(r))
	name, player := data.Players[userID]
	sum := sums[userID]
	allRank, weekRank := 0, 0
	if player {
		allRank = rankOf(game.Leaderboard(sums, data.Players, false), userID)
		weekRank = rankOf(game.Leaderboard(sums, data.Players, true), userID)
	}
	badges := game.Badges(sum, allRank)
	earned := 0
	for _, b := range badges {
		if b.Earned {
			earned++
		}
	}
	writeJSON(w, http.StatusOK, userStats{
		UserID: userID, Name: name, Player: player,
		TotalXP: sum.TotalXP, WeekXP: sum.WeekXP, Level: game.LevelFor(sum.TotalXP),
		Lessons: sum.Lessons, Courses: sum.Courses,
		Streak: sum.Streak, LongestStreak: sum.LongestStreak, ActiveToday: sum.ActiveToday,
		Rank: allRank, WeekRank: weekRank, Badges: badges, BadgesEarned: earned,
	})
}

// Leaderboard returns the top students by XP (?period=week or all, default
// all) plus the caller's own row, which is the only one shown when the caller
// is outside the top list.
func (h *StatsHandler) Leaderboard(w http.ResponseWriter, r *http.Request) {
	userID, ok := currentUser(w, r)
	if !ok {
		return
	}
	period := r.URL.Query().Get("period")
	if period != "week" {
		period = "all"
	}
	data, err := h.store.Load()
	if err != nil {
		internalError(w, err)
		return
	}
	sums := game.Summarize(data.Activity, time.Now(), requestLocation(r))
	all := game.Leaderboard(sums, data.Players, period == "week")

	var me *game.Entry
	for i := range all {
		if all[i].UserID == userID {
			me = &all[i]
			break
		}
	}
	top := all
	if len(top) > leaderboardLimit {
		top = top[:leaderboardLimit]
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"period":  period,
		"entries": top,
		"total":   len(all),
		"me":      me,
	})
}

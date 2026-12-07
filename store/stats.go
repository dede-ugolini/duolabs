package store

import (
	"time"

	"duolabs/game"
	"duolabs/model"

	"gorm.io/gorm"
)

// StatsData is what the ranking needs: every correct answer on a live lesson,
// what each live course is worth, and who may appear on the leaderboard.
type StatsData struct {
	Activity game.Activity
	Players  map[uint]string // user id -> name, students only (no admins)
}

type StatsStore interface {
	Load() (StatsData, error)
}

type SQLiteStatsStore struct {
	db *gorm.DB
}

func NewSQLiteStatsStore(db *gorm.DB) *SQLiteStatsStore {
	return &SQLiteStatsStore{db: db}
}

func (s *SQLiteStatsStore) Load() (StatsData, error) {
	data := StatsData{
		Activity: game.Activity{Courses: map[uint]game.CourseInfo{}},
		Players:  map[uint]string{},
	}

	var users []model.User
	if err := s.db.Select("id", "name").Where("role <> ?", model.RoleAdmin).Find(&users).Error; err != nil {
		return data, err
	}
	for _, u := range users {
		data.Players[u.ID] = u.Name
	}

	var courses []model.Course
	if err := s.db.Select("id", "xp").Find(&courses).Error; err != nil {
		return data, err
	}
	for _, c := range courses {
		data.Activity.Courses[c.ID] = game.CourseInfo{Xp: int(c.Xp)}
	}

	liveLessons := func(db *gorm.DB) *gorm.DB {
		return db.
			Joins("JOIN tasks ON tasks.id = lessons.task_id AND tasks.deleted_at IS NULL").
			Joins("JOIN units ON units.id = tasks.unit_id AND units.deleted_at IS NULL").
			Where("lessons.deleted_at IS NULL")
	}

	var counts []struct {
		CourseID uint
		Total    int
	}
	if err := liveLessons(s.db.Table("lessons")).
		Select("units.course_id AS course_id, COUNT(*) AS total").
		Group("units.course_id").
		Scan(&counts).Error; err != nil {
		return data, err
	}
	for _, c := range counts {
		if info, ok := data.Activity.Courses[c.CourseID]; ok {
			info.Lessons = c.Total
			data.Activity.Courses[c.CourseID] = info
		}
	}

	var rows []struct {
		UserID    uint
		CourseID  uint
		CorrectAt *time.Time
		UpdatedAt time.Time
	}
	if err := liveLessons(s.db.Table("answers").Joins("JOIN lessons ON lessons.id = answers.lesson_id")).
		Select("answers.user_id AS user_id, units.course_id AS course_id, answers.correct_at AS correct_at, answers.updated_at AS updated_at").
		Where("answers.correct = ? AND answers.deleted_at IS NULL", true).
		Scan(&rows).Error; err != nil {
		return data, err
	}
	data.Activity.Completions = make([]game.Completion, 0, len(rows))
	for _, r := range rows {
		at := r.UpdatedAt
		if r.CorrectAt != nil {
			at = *r.CorrectAt
		}
		data.Activity.Completions = append(data.Activity.Completions,
			game.Completion{UserID: r.UserID, CourseID: r.CourseID, At: at})
	}
	return data, nil
}

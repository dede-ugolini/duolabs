package store

import (
	"errors"
	"time"

	"duolabs/game"
	"duolabs/model"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	ErrNotEnrolled   = errors.New("not enrolled in this course")
	ErrInvalidChoice = errors.New("choice does not belong to this lesson")
)

type ProgressStore interface {
	// SubmitAnswer grades the answer and records it; the first correct answer
	// of a lesson earns XP, and completing the course earns its bonus. It returns
	// gorm.ErrRecordNotFound for an unknown lesson, ErrNotEnrolled when the
	// user is not enrolled in the lesson's course and ErrInvalidChoice when
	// the choice is not one of the lesson's choices.
	SubmitAnswer(userID, lessonID, choiceID uint) (model.AnswerResult, error)
	// CourseProgress returns gorm.ErrRecordNotFound for an unknown course.
	CourseProgress(userID, courseID uint) (model.CourseProgress, error)
}

type SQLiteProgressStore struct {
	db *gorm.DB
}

func NewSQLiteProgressStore(db *gorm.DB) *SQLiteProgressStore {
	return &SQLiteProgressStore{db: db}
}

// lessonsOfCourse selects the live lessons that belong to a course.
func (s *SQLiteProgressStore) lessonsOfCourse(courseID uint) *gorm.DB {
	return s.db.Table("lessons").
		Joins("JOIN tasks ON tasks.id = lessons.task_id AND tasks.deleted_at IS NULL").
		Joins("JOIN units ON units.id = tasks.unit_id AND units.deleted_at IS NULL").
		Where("units.course_id = ? AND lessons.deleted_at IS NULL", courseID)
}

func (s *SQLiteProgressStore) SubmitAnswer(userID, lessonID, choiceID uint) (model.AnswerResult, error) {
	var res model.AnswerResult
	var courseID uint
	err := s.db.Table("lessons").
		Select("units.course_id").
		Joins("JOIN tasks ON tasks.id = lessons.task_id AND tasks.deleted_at IS NULL").
		Joins("JOIN units ON units.id = tasks.unit_id AND units.deleted_at IS NULL").
		Where("lessons.id = ? AND lessons.deleted_at IS NULL", lessonID).
		Scan(&courseID).Error
	if err != nil {
		return res, err
	}
	if courseID == 0 {
		return res, gorm.ErrRecordNotFound
	}

	var enrolled int64
	if err := s.db.Model(&model.Enrollment{}).
		Where("user_id = ? AND course_id = ?", userID, courseID).
		Count(&enrolled).Error; err != nil {
		return res, err
	}
	if enrolled == 0 {
		return res, ErrNotEnrolled
	}

	var choice model.Choice
	if err := s.db.Where("id = ? AND lesson_id = ?", choiceID, lessonID).First(&choice).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return res, ErrInvalidChoice
		}
		return res, err
	}

	// Only the first correct answer pays XP. XP itself is derived from the
	// answers (see game.Summarize), so a race here can at worst show the
	// "+XP" message twice; it can never credit XP twice.
	var previous model.Answer
	if err := s.db.Where("user_id = ? AND lesson_id = ?", userID, lessonID).Limit(1).Find(&previous).Error; err != nil {
		return res, err
	}
	alreadyCorrect := previous.ID != 0 && previous.Correct

	// Single atomic upsert: concurrent submits of the same lesson cannot
	// collide on the unique (user_id, lesson_id) index, and a correct answer
	// is never overwritten by a later attempt.
	now := time.Now()
	answer := model.Answer{UserID: userID, LessonID: lessonID, ChoiceID: choiceID, Correct: choice.Correct}
	if choice.Correct {
		answer.CorrectAt = &now
	}
	err = s.db.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "lesson_id"}},
		DoUpdates: clause.Assignments(map[string]any{
			"choice_id":  gorm.Expr("CASE WHEN answers.correct THEN answers.choice_id ELSE excluded.choice_id END"),
			"correct":    gorm.Expr("answers.correct OR excluded.correct"),
			"correct_at": gorm.Expr("CASE WHEN answers.correct THEN COALESCE(answers.correct_at, answers.updated_at) WHEN excluded.correct THEN excluded.correct_at ELSE NULL END"),
			"updated_at": gorm.Expr("excluded.updated_at"),
		}),
	}).Create(&answer).Error
	if err != nil {
		return res, err
	}

	var stored model.Answer
	if err := s.db.Where("user_id = ? AND lesson_id = ?", userID, lessonID).First(&stored).Error; err != nil {
		return res, err
	}
	res.Correct = stored.Correct
	if !res.Correct || alreadyCorrect {
		return res, nil
	}

	res.XpGained = game.LessonXP
	progress, err := s.CourseProgress(userID, courseID)
	if err != nil {
		return res, err
	}
	if progress.Completed {
		res.CourseCompleted = true
		res.CourseXp = progress.CourseXp
		res.XpGained += progress.CourseXp
	}
	return res, nil
}

func (s *SQLiteProgressStore) CourseProgress(userID, courseID uint) (model.CourseProgress, error) {
	var course model.Course
	if err := s.db.Select("id", "xp").First(&course, courseID).Error; err != nil {
		return model.CourseProgress{}, err
	}

	progress := model.CourseProgress{CourseID: courseID, CompletedLessonIDs: []uint{}}

	var total int64
	if err := s.lessonsOfCourse(courseID).Count(&total).Error; err != nil {
		return progress, err
	}
	progress.TotalLessons = int(total)

	if err := s.lessonsOfCourse(courseID).
		Joins("JOIN answers ON answers.lesson_id = lessons.id AND answers.deleted_at IS NULL").
		Where("answers.user_id = ? AND answers.correct = ?", userID, true).
		Order("lessons.id").
		Pluck("lessons.id", &progress.CompletedLessonIDs).Error; err != nil {
		return progress, err
	}
	progress.CompletedLessons = len(progress.CompletedLessonIDs)
	progress.Completed = progress.TotalLessons > 0 && progress.CompletedLessons == progress.TotalLessons
	progress.CourseXp = int(course.Xp)
	progress.XpEarned = progress.CompletedLessons * game.LessonXP
	if progress.Completed {
		progress.XpEarned += progress.CourseXp
	}
	return progress, nil
}

package model

import (
	"time"

	"gorm.io/gorm"
)

// Answer is a user's latest attempt at a lesson. Once Correct is true it
// stays true: the lesson counts as completed.
type Answer struct {
	gorm.Model
	UserID   uint `json:"user_id" gorm:"uniqueIndex:idx_answer_user_lesson"`
	LessonID uint `json:"lesson_id" gorm:"uniqueIndex:idx_answer_user_lesson"`
	ChoiceID uint `json:"choice_id"`
	Correct  bool `json:"correct"`
	// CorrectAt is when the lesson was first answered correctly (the moment
	// the XP was earned). Rows from before this column fall back to UpdatedAt.
	CorrectAt *time.Time `json:"-"`
}

// AnswerResult is what the student gets back after answering: whether it was
// right and the XP it was worth (only the first correct answer pays).
type AnswerResult struct {
	Correct         bool `json:"correct"`
	XpGained        int  `json:"xp_gained"`
	CourseCompleted bool `json:"course_completed"`
	CourseXp        int  `json:"course_xp"`
}

type CourseProgress struct {
	CourseID           uint   `json:"course_id"`
	TotalLessons       int    `json:"total_lessons"`
	CompletedLessons   int    `json:"completed_lessons"`
	Completed          bool   `json:"completed"`
	XpEarned           int    `json:"xp_earned"`
	CourseXp           int    `json:"course_xp"`
	CompletedLessonIDs []uint `json:"completed_lesson_ids"`
}

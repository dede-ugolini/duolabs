// Package store provides the store
package store

import (
	"duolabs/model"

	"gorm.io/gorm"
)

type CourseStore interface {
	FindAll() ([]model.Course, error)
	FindByID(id int) (model.Course, error)
	Create(course *model.Course) error
	Delete(id int) error
	Update(course *model.Course, id int) error
}

type SQLiteCourseStore struct {
	db *gorm.DB
}

func NewSQLiteCourseStore(db *gorm.DB) *SQLiteCourseStore {
	return &SQLiteCourseStore{db: db}
}

func (s *SQLiteCourseStore) FindAll() ([]model.Course, error) {
	var courses []model.Course
	if err := s.db.Order("created_at desc").Find(&courses).Error; err != nil {
		return nil, err
	}
	var counts []struct {
		CourseID uint
		Total    int64
	}
	err := s.db.Table("lessons").
		Select("units.course_id AS course_id, COUNT(*) AS total").
		Joins("JOIN tasks ON tasks.id = lessons.task_id AND tasks.deleted_at IS NULL").
		Joins("JOIN units ON units.id = tasks.unit_id AND units.deleted_at IS NULL").
		Where("lessons.deleted_at IS NULL").
		Group("units.course_id").
		Scan(&counts).Error
	if err != nil {
		return nil, err
	}
	byCourse := make(map[uint]int64, len(counts))
	for _, c := range counts {
		byCourse[c.CourseID] = c.Total
	}
	for i := range courses {
		courses[i].LessonCount = byCourse[courses[i].ID]
	}
	return courses, nil
}

func (s *SQLiteCourseStore) FindByID(id int) (model.Course, error) {
	var course model.Course
	err := s.db.Preload("Units.Tasks.Lessons.Choices").First(&course, id).Error
	return course, err
}

func (s *SQLiteCourseStore) Create(course *model.Course) error {
	return s.db.Create(course).Error
}

func (s *SQLiteCourseStore) Delete(id int) error {
	result := s.db.Delete(&model.Course{}, id)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (s *SQLiteCourseStore) Update(course *model.Course, id int) error {
	result := s.db.Model(&model.Course{}).Where("id = ?", id).Updates(course)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

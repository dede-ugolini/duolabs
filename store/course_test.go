package store

import (
	"path/filepath"
	"testing"

	"duolabs/model"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestFindAll_FillsLessonCount(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "store.db")), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sqlDB.Close() }) // Windows cannot remove an open file
	if err := db.AutoMigrate(&model.Course{}, &model.Unit{}, &model.Task{}, &model.Lesson{}, &model.Choice{}); err != nil {
		t.Fatal(err)
	}
	full := model.Course{Title: "Cheio", Units: []model.Unit{{Title: "U", Tasks: []model.Task{
		{Title: "T1", Lessons: []model.Lesson{{Question: "a?"}, {Question: "b?"}}},
		{Title: "T2", Lessons: []model.Lesson{{Question: "c?"}}},
	}}}}
	empty := model.Course{Title: "Vazio", Units: []model.Unit{{Title: "U", Tasks: []model.Task{{Title: "T"}}}}}
	for _, c := range []*model.Course{&full, &empty} {
		if err := db.Create(c).Error; err != nil {
			t.Fatal(err)
		}
	}
	// A soft-deleted lesson does not count.
	if err := db.Delete(&full.Units[0].Tasks[1].Lessons[0]).Error; err != nil {
		t.Fatal(err)
	}

	courses, err := NewSQLiteCourseStore(db).FindAll()
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]int64{}
	for _, c := range courses {
		got[c.Title] = c.LessonCount
	}
	if got["Cheio"] != 2 || got["Vazio"] != 0 || len(got) != 2 {
		t.Fatalf("lesson counts = %v, want Cheio=2 Vazio=0", got)
	}
}

// Package app wires the database, seed and HTTP routes. Both main.go (local
// server / Docker) and the Vercel function in api/ use it.
package app

import (
	"log"
	"net/http"
	"os"
	"time"

	"duolabs/handler"
	"duolabs/model"
	"duolabs/seed"
	"duolabs/store"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const defaultAdminPassword = "admin123"

// DatabaseURL returns the Postgres connection string from $DATABASE_URL or,
// as set by the Vercel/Neon integration, $POSTGRES_URL. Empty means SQLite.
func DatabaseURL() string {
	if url := os.Getenv("DATABASE_URL"); url != "" {
		return url
	}
	return os.Getenv("POSTGRES_URL")
}

// OpenDatabase connects to Postgres when postgresURL is set, otherwise opens
// the SQLite file at sqlitePath, and creates or updates every table.
func OpenDatabase(postgresURL, sqlitePath string) (*gorm.DB, error) {
	// "record not found" is a normal answer here (e.g. checking whether a
	// name is taken), so it is not logged as an error.
	quiet := logger.New(log.New(os.Stdout, "", log.LstdFlags), logger.Config{
		SlowThreshold:             200 * time.Millisecond,
		LogLevel:                  logger.Warn,
		IgnoreRecordNotFoundError: true,
	})
	dialector := sqlite.Open(sqlitePath)
	if postgresURL != "" {
		// Simple protocol: the serverless connection string usually goes
		// through a pooler (PgBouncer), where cached prepared statements break.
		dialector = postgres.New(postgres.Config{DSN: postgresURL, PreferSimpleProtocol: true})
	}
	db, err := gorm.Open(dialector, &gorm.Config{Logger: quiet})
	if err != nil {
		return nil, err
	}
	err = db.AutoMigrate(
		&model.Course{}, &model.Unit{}, &model.Task{}, &model.Lesson{}, &model.Choice{},
		&model.User{}, &model.Enrollment{}, &model.Answer{},
	)
	return db, err
}

// ConfigureAuth reads the JWT signing key from $JWT_SECRET. Without it the
// handler package keeps its development default, which anyone can forge.
func ConfigureAuth() {
	if secret := os.Getenv("JWT_SECRET"); secret != "" {
		handler.SetJWTSecret(secret)
		return
	}
	log.Println("WARNING: JWT_SECRET is not set; using the insecure development default")
}

// Seed fills the database with the sample courses, keeps old ones up to date
// and makes sure the admin account exists.
func Seed(db *gorm.DB) error {
	if err := seed.Run(db); err != nil {
		log.Printf("seed.Run: %v", err)
	}
	if err := seed.Upgrade(db); err != nil {
		log.Printf("seed.Upgrade: %v", err)
	}

	adminName := envOr("ADMIN_NAME", "admin")
	adminPassword := os.Getenv("ADMIN_PASSWORD")
	if adminPassword == "" {
		log.Printf("WARNING: ADMIN_PASSWORD is not set; the admin password is %q", defaultAdminPassword)
		adminPassword = defaultAdminPassword
	}
	if err := seed.EnsureAdmin(store.NewSQLiteUserStore(db), adminName, adminPassword); err != nil {
		return err
	}
	log.Printf("Admin user %q ready", adminName)
	return nil
}

// NewRouter wires stores, handlers and the API routes. Writes to courses
// require an admin token; enrolling and answering require any logged-in user.
// The returned mux does not serve the frontend.
func NewRouter(db *gorm.DB) *http.ServeMux {
	courses := handler.NewCourseHandler(store.NewSQLiteCourseStore(db))
	users := handler.NewUserHandler(store.NewSQLiteUserStore(db))
	enrollments := handler.NewEnrollmentHandler(store.NewSQLiteEnrollmentStore(db))
	progress := handler.NewProgressHandler(store.NewSQLiteProgressStore(db))
	stats := handler.NewStatsHandler(store.NewSQLiteStatsStore(db))

	mux := http.NewServeMux()

	mux.HandleFunc("GET /courses", courses.GetAll)
	mux.HandleFunc("POST /courses", handler.AdminMiddleware(courses.Create))
	mux.HandleFunc("GET /courses/{id}", courses.GetByID)
	mux.HandleFunc("DELETE /courses/{id}", handler.AdminMiddleware(courses.Delete))
	mux.HandleFunc("PUT /courses/{id}", handler.AdminMiddleware(courses.Update))

	mux.HandleFunc("GET /courses/{id}/progress", handler.AuthMiddleware(progress.CourseProgress))
	mux.HandleFunc("POST /lessons/{id}/answer", handler.AuthMiddleware(progress.Answer))

	mux.HandleFunc("GET /me/stats", handler.AuthMiddleware(stats.Me))
	mux.HandleFunc("GET /leaderboard", handler.AuthMiddleware(stats.Leaderboard))

	mux.HandleFunc("POST /register", users.Register)
	mux.HandleFunc("POST /login", users.Login)

	mux.HandleFunc("POST /enrollments", handler.AuthMiddleware(enrollments.Enroll))
	mux.HandleFunc("DELETE /enrollments/{id}", handler.AuthMiddleware(enrollments.Unenroll))
	mux.HandleFunc("GET /enrollments", enrollments.FindAll)
	mux.HandleFunc("GET /enrollments/user/{user_id}", enrollments.FindByUser)
	mux.HandleFunc("GET /enrollments/course/{course_id}", enrollments.FindByCourse)

	return mux
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

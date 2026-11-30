package api

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestHandler_StripsAPIPrefix(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("POSTGRES_URL", "")
	// Not t.TempDir(): the package keeps the database open for the whole
	// process, and Windows cannot delete an open file.
	dir, err := os.MkdirTemp("", "duolabs-api-*")
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("DB_PATH", filepath.Join(dir, "api.db"))
	t.Setenv("ADMIN_PASSWORD", "test-admin")

	rec := httptest.NewRecorder()
	Handler(rec, httptest.NewRequest(http.MethodGet, "/api/courses", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "Go Fundamentals") {
		t.Fatalf("GET /api/courses = %d %.200s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	Handler(rec, httptest.NewRequest(http.MethodPost, "/api/enrollments", strings.NewReader(`{"course_id":1}`)))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("POST /api/enrollments without token = %d, want 401", rec.Code)
	}
}

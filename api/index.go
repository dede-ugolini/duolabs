// Package api is the Vercel serverless entry point: every /api/* request is
// rewritten here (see vercel.json) and served by the same router as main.go.
package api

import (
	"log"
	"net/http"
	"os"
	"strings"
	"sync"

	"duolabs/app"
	"duolabs/handler"
)

var (
	mu     sync.Mutex
	router http.Handler
)

// getRouter builds the router on the first request of each instance (cold
// start) and retries on the next request if that failed. Without Postgres it
// falls back to SQLite in /tmp, which Vercel wipes between instances (demo
// only).
func getRouter() (http.Handler, error) {
	mu.Lock()
	defer mu.Unlock()
	if router != nil {
		return router, nil
	}
	sqlitePath := os.Getenv("DB_PATH")
	if sqlitePath == "" {
		sqlitePath = "/tmp/duolabs.db"
	}
	db, err := app.OpenDatabase(app.DatabaseURL(), sqlitePath)
	if err != nil {
		return nil, err
	}
	app.ConfigureAuth()
	if err := app.Seed(db); err != nil {
		return nil, err
	}
	router = handler.CORSMiddleware(app.NewRouter(db))
	return router, nil
}

// Handler is the function Vercel invokes.
func Handler(w http.ResponseWriter, r *http.Request) {
	router, err := getRouter()
	if err != nil {
		log.Printf("startup failed: %v", err)
		http.Error(w, "service unavailable", http.StatusServiceUnavailable)
		return
	}
	// The frontend calls /api/<route>; the router knows only <route>.
	if rest, ok := strings.CutPrefix(r.URL.Path, "/api"); ok {
		r.URL.Path = rest
		r.URL.RawPath = ""
	}
	router.ServeHTTP(w, r)
}

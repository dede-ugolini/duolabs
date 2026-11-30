package main

import (
	"log"
	"net/http"
	"os"

	"duolabs/app"
	"duolabs/handler"
)

func main() {
	db, err := app.OpenDatabase(app.DatabaseURL(), envOr("DB_PATH", "duolabs.db"))
	if err != nil {
		log.Fatal(err)
	}

	app.ConfigureAuth()
	if err := app.Seed(db); err != nil {
		log.Fatal(err)
	}

	staticDir := envOr("STATIC_DIR", defaultStaticDir())
	mux := app.NewRouter(db)
	mux.HandleFunc("GET /", handler.StaticHandler(staticDir))

	addr := ":" + envOr("PORT", "8081")
	log.Printf("API running on %s (static files from %s)", addr, staticDir)
	log.Fatal(http.ListenAndServe(addr, handler.CORSMiddleware(mux)))
}

// defaultStaticDir is "static" (the Docker image layout) or, when it does not
// exist, the frontend build in the repo, so `go run main.go` serves the app.
func defaultStaticDir() string {
	if _, err := os.Stat("static"); err != nil {
		return "frontend/dist"
	}
	return "static"
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

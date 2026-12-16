package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
)

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
func main() {
	gin.SetMode(gin.ReleaseMode)
	data := env("DATA_DIR", "data")
	var repository Repository
	if dsn := os.Getenv("MYSQL_DSN"); dsn != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		store, err := newMySQLRepository(ctx, dsn)
		cancel()
		if err != nil {
			log.Fatalf("connect MySQL: %v", err)
		}
		defer store.db.Close()
		repository = store
	} else {
		if os.Getenv("APP_ENV") == "production" {
			log.Fatal("MYSQL_DSN is required in production")
		}
		store, err := newFileRepository(filepath.Join(data, "trees"))
		if err != nil {
			log.Fatal(err)
		}
		repository = store
	}
	var cache TreeCache
	if address := os.Getenv("REDIS_ADDR"); address != "" {
		redisCache := newRedisCache(address, os.Getenv("REDIS_PASSWORD"))
		defer redisCache.client.Close()
		cache = redisCache
	}
	api := &API{repository: repository, cache: cache, web: env("WEB_DIR", "../frontend/dist/build/h5"), limiter: &requestLimiter{}}
	server := &http.Server{Addr: env("LISTEN_ADDR", "127.0.0.1:8080"), Handler: api.routes(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 25 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		log.Printf("Winter Letter listening on %s; storage=%s; Redis configured=%t", server.Addr, repository.Kind(), cache != nil)
		var err error
		if cert := os.Getenv("TLS_CERT"); cert != "" {
			err = server.ListenAndServeTLS(cert, os.Getenv("TLS_KEY"))
		} else {
			err = server.ListenAndServe()
		}
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(shutdown)
}

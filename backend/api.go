package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

const maxPhotoBytes = 5 << 20
const maxAudioBytes = 8 << 20

var idPattern = regexp.MustCompile(`^[a-f0-9]{32}$`)
var demoPattern = regexp.MustCompile(`^demo-[1-4]$`)

func validID(id string) bool { return idPattern.MatchString(id) }
func newID() (string, error) {
	var data [16]byte
	_, err := rand.Read(data[:])
	return hex.EncodeToString(data[:]), err
}

type API struct {
	repository Repository
	cache      TreeCache
	web        string
	limiter    *requestLimiter
}
type createTreeRequest struct {
	Recipient string   `json:"recipient"`
	Message   string   `json:"message"`
	Palette   string   `json:"palette"`
	Photos    []string `json:"photos"`
	Music     string   `json:"music"`
	MusicName string   `json:"music_name"`
}

func respondError(c *gin.Context, status int, code string) {
	c.AbortWithStatusJSON(status, gin.H{"error": code})
}
func (a *API) routes() *gin.Engine {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.SetTrustedProxies(nil)
	router.Use(func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "same-origin")
		origin := c.GetHeader("Origin")
		if origin == "http://127.0.0.1:5173" || origin == "http://localhost:5173" {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Vary", "Origin")
			c.Header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type")
		}
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})
	router.GET("/api/healthz", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "storage": a.repository.Kind(), "redis_configured": a.cache != nil})
	})
	router.GET("/api/readyz", func(c *gin.Context) {
		if err := a.repository.Health(c.Request.Context()); err != nil {
			respondError(c, 503, "storage_unavailable")
			return
		}
		c.JSON(200, gin.H{"status": "ready"})
	})
	router.POST("/api/v1/photos", a.limitWrites, a.uploadPhoto)
	router.POST("/api/v1/photos/raw", a.limitWrites, a.uploadRawPhoto)
	router.GET("/api/v1/photos/:id", a.getPhoto)
	router.POST("/api/v1/audio", a.limitWrites, a.uploadAudio)
	router.POST("/api/v1/audio/raw", a.limitWrites, a.uploadRawAudio)
	router.GET("/api/v1/audio/:id", a.getAudio)
	router.POST("/api/v1/trees", a.limitWrites, a.createTree)
	router.GET("/api/v1/trees/:id", a.getTree)
	router.NoRoute(func(c *gin.Context) {
		if c.Request.Method != "GET" && c.Request.Method != "HEAD" || strings.HasPrefix(c.Request.URL.Path, "/api/") {
			respondError(c, 404, "not_found")
			return
		}
		clean := filepath.Clean("/" + c.Request.URL.Path)
		file := filepath.Join(a.web, strings.TrimPrefix(clean, string(filepath.Separator)))
		if stat, err := os.Stat(file); err == nil && !stat.IsDir() {
			c.File(file)
			return
		}
		index := filepath.Join(a.web, "index.html")
		if _, err := os.Stat(index); err != nil {
			respondError(c, 404, "frontend_not_built")
			return
		}
		c.File(index)
	})
	return router
}
func (a *API) limitWrites(c *gin.Context) {
	if a.limiter != nil && !a.limiter.allow(c.ClientIP()) {
		c.Header("Retry-After", "60")
		respondError(c, 429, "too_many_requests")
		return
	}
	c.Next()
}
func (a *API) uploadPhoto(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxPhotoBytes+(256<<10))
	file, _, err := c.Request.FormFile("photo")
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			respondError(c, 413, "photo_too_large")
		} else {
			respondError(c, 400, "photo_required")
		}
		return
	}
	defer file.Close()
	defer func() {
		if c.Request.MultipartForm != nil {
			c.Request.MultipartForm.RemoveAll()
		}
	}()
	a.savePhoto(c, file)
}
func (a *API) uploadRawPhoto(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxPhotoBytes+1)
	a.savePhoto(c, c.Request.Body)
}
func (a *API) savePhoto(c *gin.Context, reader io.Reader) {
	data, err := io.ReadAll(io.LimitReader(reader, maxPhotoBytes+1))
	if err != nil || len(data) > maxPhotoBytes {
		respondError(c, 413, "photo_too_large")
		return
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || format != "jpeg" && format != "png" {
		respondError(c, 400, "unsupported_photo")
		return
	}
	if config.Width < 1 || config.Height < 1 || config.Width > 6000 || config.Height > 6000 || int64(config.Width)*int64(config.Height) > 24_000_000 {
		respondError(c, 400, "photo_dimensions")
		return
	}
	id, err := newID()
	if err != nil {
		respondError(c, 500, "save_failed")
		return
	}
	mime := "image/jpeg"
	if format == "png" {
		mime = "image/png"
	}
	if err = a.repository.PutPhoto(c.Request.Context(), Photo{ID: id, MIME: mime, Data: data}); err != nil {
		log.Printf("save photo: %v", err)
		respondError(c, 500, "save_failed")
		return
	}
	c.JSON(201, gin.H{"id": id, "url": "/api/v1/photos/" + id})
}
func (a *API) getPhoto(c *gin.Context) {
	id := c.Param("id")
	if !validID(id) {
		respondError(c, 404, "not_found")
		return
	}
	photo, err := a.repository.GetPhoto(c.Request.Context(), id)
	if errors.Is(err, errNotFound) {
		respondError(c, 404, "not_found")
		return
	}
	if err != nil {
		respondError(c, 503, "storage_unavailable")
		return
	}
	c.Header("Cache-Control", "public, max-age=86400, immutable")
	c.Data(200, photo.MIME, photo.Data)
}
func (a *API) uploadAudio(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxAudioBytes+(256<<10))
	file, _, err := c.Request.FormFile("audio")
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			respondError(c, 413, "audio_too_large")
		} else {
			respondError(c, 400, "audio_required")
		}
		return
	}
	defer file.Close()
	defer func() {
		if c.Request.MultipartForm != nil {
			c.Request.MultipartForm.RemoveAll()
		}
	}()
	a.saveAudio(c, file)
}
func (a *API) uploadRawAudio(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxAudioBytes+1)
	a.saveAudio(c, c.Request.Body)
}
func audioMIME(data []byte) string {
	if len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WAVE" {
		return "audio/wav"
	}
	if len(data) >= 8 && string(data[4:8]) == "ftyp" {
		return "audio/mp4"
	}
	if len(data) >= 2 && data[0] == 0xff && (data[1]&0xf6) == 0xf0 {
		return "audio/aac"
	}
	if len(data) >= 3 && string(data[:3]) == "ID3" || len(data) >= 2 && data[0] == 0xff && data[1]&0xe0 == 0xe0 && data[1]&0x06 != 0 {
		return "audio/mpeg"
	}
	return ""
}
func (a *API) saveAudio(c *gin.Context, reader io.Reader) {
	data, err := io.ReadAll(io.LimitReader(reader, maxAudioBytes+1))
	if err != nil || len(data) > maxAudioBytes {
		respondError(c, 413, "audio_too_large")
		return
	}
	mime := audioMIME(data)
	if mime == "" {
		respondError(c, 400, "unsupported_audio")
		return
	}
	id, err := newID()
	if err != nil {
		respondError(c, 500, "save_failed")
		return
	}
	if err = a.repository.PutAudio(c.Request.Context(), Audio{ID: id, MIME: mime, Data: data}); err != nil {
		log.Printf("save audio: %v", err)
		respondError(c, 500, "save_failed")
		return
	}
	c.JSON(201, gin.H{"id": id, "url": "/api/v1/audio/" + id, "mime": mime})
}
func (a *API) getAudio(c *gin.Context) {
	id := c.Param("id")
	if !validID(id) {
		respondError(c, 404, "not_found")
		return
	}
	audio, err := a.repository.GetAudio(c.Request.Context(), id)
	if errors.Is(err, errNotFound) {
		respondError(c, 404, "not_found")
		return
	}
	if err != nil {
		respondError(c, 503, "storage_unavailable")
		return
	}
	c.Header("Cache-Control", "public, max-age=86400, immutable")
	c.Header("Content-Type", audio.MIME)
	http.ServeContent(c.Writer, c.Request, "music", time.Time{}, bytes.NewReader(audio.Data))
}
func (a *API) createTree(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 32<<10)
	var request createTreeRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		respondError(c, 400, "invalid_tree")
		return
	}
	request.Recipient = strings.TrimSpace(request.Recipient)
	request.Message = strings.TrimSpace(request.Message)
	if request.Recipient == "" || utf8.RuneCountInString(request.Recipient) > 12 || request.Message == "" || utf8.RuneCountInString(request.Message) > 60 || len(request.Photos) > 6 {
		respondError(c, 400, "invalid_tree")
		return
	}
	if request.Palette != "gold" && request.Palette != "rose" && request.Palette != "ice" {
		respondError(c, 400, "invalid_palette")
		return
	}
	if request.Music != "" && request.Music != "bells" && request.Music != "snow" {
		if !validID(request.Music) || utf8.RuneCountInString(request.MusicName) > 80 {
			respondError(c, 400, "invalid_music")
			return
		}
		found, err := a.repository.HasAudio(c.Request.Context(), request.Music)
		if err != nil {
			respondError(c, 503, "storage_unavailable")
			return
		}
		if !found {
			respondError(c, 400, "unknown_audio")
			return
		}
	}
	for _, id := range request.Photos {
		if demoPattern.MatchString(id) {
			continue
		}
		if !validID(id) {
			respondError(c, 400, "unknown_photo")
			return
		}
		found, err := a.repository.HasPhoto(c.Request.Context(), id)
		if err != nil {
			respondError(c, 503, "storage_unavailable")
			return
		}
		if !found {
			respondError(c, 400, "unknown_photo")
			return
		}
	}
	id, err := newID()
	if err != nil {
		respondError(c, 500, "save_failed")
		return
	}
	tree := Tree{ID: id, Recipient: request.Recipient, Message: request.Message, Palette: request.Palette, Photos: request.Photos, Music: request.Music, MusicName: request.MusicName, CreatedAt: time.Now().UTC(), ExpiresAt: time.Now().UTC().Add(30 * 24 * time.Hour)}
	if tree.Photos == nil {
		tree.Photos = []string{}
	}
	if err = a.repository.Put(c.Request.Context(), tree); err != nil {
		log.Printf("save tree: %v", err)
		respondError(c, 503, "save_failed")
		return
	}
	if a.cache != nil {
		_ = a.cache.Set(c.Request.Context(), tree)
	}
	c.JSON(201, tree)
}
func (a *API) getTree(c *gin.Context) {
	id := c.Param("id")
	if !validID(id) {
		respondError(c, 404, "not_found")
		return
	}
	if a.cache != nil {
		if tree, err := a.cache.Get(c.Request.Context(), id); err == nil {
			c.JSON(200, tree)
			return
		}
	}
	tree, err := a.repository.Get(c.Request.Context(), id)
	if errors.Is(err, errNotFound) {
		respondError(c, 404, "not_found")
		return
	}
	if err != nil {
		log.Printf("get tree: %v", err)
		respondError(c, 503, "storage_unavailable")
		return
	}
	if a.cache != nil {
		_ = a.cache.Set(c.Request.Context(), tree)
	}
	c.JSON(200, tree)
}

type rateWindow struct {
	count int
	at    time.Time
}
type requestLimiter struct {
	mu      sync.Mutex
	clients map[string]rateWindow
}

func (l *requestLimiter) allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if l.clients == nil {
		l.clients = make(map[string]rateWindow)
	}
	if len(l.clients) > 10000 {
		for key, value := range l.clients {
			if now.Sub(value.at) > time.Minute {
				delete(l.clients, key)
			}
		}
		if len(l.clients) > 10000 {
			return false
		}
	}
	window := l.clients[ip]
	if now.Sub(window.at) >= time.Minute {
		window = rateWindow{at: now}
	}
	window.count++
	l.clients[ip] = window
	return window.count <= 60
}

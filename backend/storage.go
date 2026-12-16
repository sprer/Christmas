package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"
)

var errNotFound = errors.New("tree not found")

type Tree struct {
	ID        string    `json:"id"`
	Recipient string    `json:"recipient"`
	Message   string    `json:"message"`
	Palette   string    `json:"palette"`
	Photos    []string  `json:"photos"`
	Music     string    `json:"music,omitempty"`
	MusicName string    `json:"music_name,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
}

type Repository interface {
	Put(context.Context, Tree) error
	Get(context.Context, string) (Tree, error)
	PutPhoto(context.Context, Photo) error
	GetPhoto(context.Context, string) (Photo, error)
	HasPhoto(context.Context, string) (bool, error)
	PutAudio(context.Context, Audio) error
	GetAudio(context.Context, string) (Audio, error)
	HasAudio(context.Context, string) (bool, error)
	Health(context.Context) error
	Kind() string
}

type FileRepository struct{ directory string }

type Photo struct {
	ID   string
	MIME string
	Data []byte
}

type Audio struct {
	ID   string
	MIME string
	Data []byte
}

func newFileRepository(directory string) (*FileRepository, error) {
	if err := os.MkdirAll(directory, 0700); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(filepath.Dir(directory), "photos"), 0700); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(filepath.Dir(directory), "audio"), 0700); err != nil {
		return nil, err
	}
	return &FileRepository{directory}, nil
}

func (r *FileRepository) photoPath(id string) (string, string, bool) {
	if !validID(id) {
		return "", "", false
	}
	for _, kind := range []struct{ extension, mime string }{{".jpg", "image/jpeg"}, {".png", "image/png"}} {
		file := filepath.Join(filepath.Dir(r.directory), "photos", id+kind.extension)
		if info, err := os.Stat(file); err == nil && info.Mode().IsRegular() {
			return file, kind.mime, true
		}
	}
	return "", "", false
}
func (r *FileRepository) PutPhoto(_ context.Context, photo Photo) error {
	if !validID(photo.ID) {
		return errors.New("invalid photo ID")
	}
	extension := ".jpg"
	if photo.MIME == "image/png" {
		extension = ".png"
	}
	return os.WriteFile(filepath.Join(filepath.Dir(r.directory), "photos", photo.ID+extension), photo.Data, 0600)
}
func (r *FileRepository) GetPhoto(_ context.Context, id string) (Photo, error) {
	file, mime, exists := r.photoPath(id)
	if !exists {
		return Photo{}, errNotFound
	}
	data, err := os.ReadFile(file)
	return Photo{ID: id, MIME: mime, Data: data}, err
}
func (r *FileRepository) HasPhoto(_ context.Context, id string) (bool, error) {
	_, _, exists := r.photoPath(id)
	return exists, nil
}
func (r *FileRepository) audioPath(id string) (string, string, bool) {
	if !validID(id) {
		return "", "", false
	}
	for _, kind := range []struct{ extension, mime string }{{".mp3", "audio/mpeg"}, {".m4a", "audio/mp4"}, {".wav", "audio/wav"}, {".aac", "audio/aac"}} {
		file := filepath.Join(filepath.Dir(r.directory), "audio", id+kind.extension)
		if info, err := os.Stat(file); err == nil && info.Mode().IsRegular() {
			return file, kind.mime, true
		}
	}
	return "", "", false
}
func (r *FileRepository) PutAudio(_ context.Context, audio Audio) error {
	if !validID(audio.ID) {
		return errors.New("invalid audio ID")
	}
	extension := map[string]string{"audio/mpeg": ".mp3", "audio/mp4": ".m4a", "audio/wav": ".wav", "audio/aac": ".aac"}[audio.MIME]
	if extension == "" {
		return errors.New("invalid audio MIME")
	}
	return os.WriteFile(filepath.Join(filepath.Dir(r.directory), "audio", audio.ID+extension), audio.Data, 0600)
}
func (r *FileRepository) GetAudio(_ context.Context, id string) (Audio, error) {
	file, mime, exists := r.audioPath(id)
	if !exists {
		return Audio{}, errNotFound
	}
	data, err := os.ReadFile(file)
	return Audio{ID: id, MIME: mime, Data: data}, err
}
func (r *FileRepository) HasAudio(_ context.Context, id string) (bool, error) {
	_, _, exists := r.audioPath(id)
	return exists, nil
}
func (r *FileRepository) Kind() string                 { return "file-development" }
func (r *FileRepository) Health(context.Context) error { _, err := os.Stat(r.directory); return err }
func (r *FileRepository) Put(_ context.Context, tree Tree) error {
	data, err := json.Marshal(tree)
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(r.directory, ".tree-")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	if _, err = file.Write(data); err != nil {
		file.Close()
		return err
	}
	if err = file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), filepath.Join(r.directory, tree.ID+".json"))
}
func (r *FileRepository) Get(_ context.Context, id string) (Tree, error) {
	var tree Tree
	if !validID(id) {
		return tree, errNotFound
	}
	data, err := os.ReadFile(filepath.Join(r.directory, id+".json"))
	if errors.Is(err, os.ErrNotExist) {
		return tree, errNotFound
	}
	if err != nil {
		return tree, err
	}
	if err = json.Unmarshal(data, &tree); err != nil {
		return tree, err
	}
	if !tree.ExpiresAt.After(time.Now()) {
		return Tree{}, errNotFound
	}
	return tree, nil
}

type MySQLRepository struct{ db *sql.DB }

func newMySQLRepository(ctx context.Context, dsn string) (*MySQLRepository, error) {
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(3)
	db.SetConnMaxLifetime(5 * time.Minute)
	if err = db.PingContext(ctx); err != nil {
		db.Close()
		return nil, err
	}
	_, err = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS winter_trees (
id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
payload JSON NOT NULL,
expires_at DATETIME(6) NOT NULL,
INDEX idx_winter_trees_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
	if err != nil {
		db.Close()
		return nil, err
	}
	_, err = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS winter_photos (
id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
mime VARCHAR(32) NOT NULL,
image_data MEDIUMBLOB NOT NULL,
created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
	if err != nil {
		db.Close()
		return nil, err
	}
	_, err = db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS winter_audio (
id CHAR(32) CHARACTER SET ascii PRIMARY KEY,
mime VARCHAR(32) NOT NULL,
audio_data MEDIUMBLOB NOT NULL,
created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
	if err != nil {
		db.Close()
		return nil, err
	}
	return &MySQLRepository{db}, nil
}

func (r *MySQLRepository) PutPhoto(ctx context.Context, photo Photo) error {
	_, err := r.db.ExecContext(ctx, "INSERT INTO winter_photos (id, mime, image_data) VALUES (?, ?, ?)", photo.ID, photo.MIME, photo.Data)
	return err
}
func (r *MySQLRepository) GetPhoto(ctx context.Context, id string) (Photo, error) {
	photo := Photo{ID: id}
	err := r.db.QueryRowContext(ctx, "SELECT mime, image_data FROM winter_photos WHERE id = ?", id).Scan(&photo.MIME, &photo.Data)
	if errors.Is(err, sql.ErrNoRows) {
		return Photo{}, errNotFound
	}
	return photo, err
}
func (r *MySQLRepository) HasPhoto(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := r.db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM winter_photos WHERE id = ?)", id).Scan(&exists)
	return exists, err
}
func (r *MySQLRepository) PutAudio(ctx context.Context, audio Audio) error {
	_, err := r.db.ExecContext(ctx, "INSERT INTO winter_audio (id, mime, audio_data) VALUES (?, ?, ?)", audio.ID, audio.MIME, audio.Data)
	return err
}
func (r *MySQLRepository) GetAudio(ctx context.Context, id string) (Audio, error) {
	audio := Audio{ID: id}
	err := r.db.QueryRowContext(ctx, "SELECT mime, audio_data FROM winter_audio WHERE id = ?", id).Scan(&audio.MIME, &audio.Data)
	if errors.Is(err, sql.ErrNoRows) {
		return Audio{}, errNotFound
	}
	return audio, err
}
func (r *MySQLRepository) HasAudio(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := r.db.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM winter_audio WHERE id = ?)", id).Scan(&exists)
	return exists, err
}
func (r *MySQLRepository) Kind() string                     { return "mysql" }
func (r *MySQLRepository) Health(ctx context.Context) error { return r.db.PingContext(ctx) }
func (r *MySQLRepository) Put(ctx context.Context, tree Tree) error {
	data, err := json.Marshal(tree)
	if err != nil {
		return err
	}
	_, err = r.db.ExecContext(ctx, "INSERT INTO winter_trees (id, payload, expires_at) VALUES (?, ?, ?)", tree.ID, data, tree.ExpiresAt.UTC())
	return err
}
func (r *MySQLRepository) Get(ctx context.Context, id string) (Tree, error) {
	var tree Tree
	var data []byte
	err := r.db.QueryRowContext(ctx, "SELECT payload FROM winter_trees WHERE id = ? AND expires_at > UTC_TIMESTAMP(6)", id).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return tree, errNotFound
	}
	if err != nil {
		return tree, err
	}
	err = json.Unmarshal(data, &tree)
	return tree, err
}

type TreeCache interface {
	Get(context.Context, string) (Tree, error)
	Set(context.Context, Tree) error
}
type RedisCache struct{ client *redis.Client }

func newRedisCache(address, password string) *RedisCache {
	return &RedisCache{redis.NewClient(&redis.Options{Addr: address, Password: password,
		PoolSize: 4, MaxRetries: -1, DialTimeout: 400 * time.Millisecond,
		ReadTimeout: 150 * time.Millisecond, WriteTimeout: 150 * time.Millisecond, ContextTimeoutEnabled: true})}
}
func (r *RedisCache) Get(ctx context.Context, id string) (Tree, error) {
	var tree Tree
	timeout, cancel := context.WithTimeout(ctx, 180*time.Millisecond)
	defer cancel()
	data, err := r.client.Get(timeout, "winter:tree:"+id).Bytes()
	if err != nil {
		return tree, err
	}
	err = json.Unmarshal(data, &tree)
	if err == nil && !tree.ExpiresAt.After(time.Now()) {
		return Tree{}, errNotFound
	}
	return tree, err
}
func (r *RedisCache) Set(ctx context.Context, tree Tree) error {
	data, err := json.Marshal(tree)
	if err != nil {
		return err
	}
	ttl := min(24*time.Hour, time.Until(tree.ExpiresAt))
	if ttl <= 0 {
		return nil
	}
	timeout, cancel := context.WithTimeout(ctx, 180*time.Millisecond)
	defer cancel()
	return r.client.Set(timeout, "winter:tree:"+tree.ID, data, ttl).Err()
}

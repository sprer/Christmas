//go:build integration

package main

import (
	"context"
	"os"
	"testing"
	"time"
)

func TestMySQLAndRedisRoundTrip(t *testing.T) {
	dsn, address := os.Getenv("MYSQL_TEST_DSN"), os.Getenv("REDIS_TEST_ADDR")
	if dsn == "" || address == "" {
		t.Fatal("integration checks require MYSQL_TEST_DSN and REDIS_TEST_ADDR")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	repo, err := newMySQLRepository(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer repo.db.Close()
	cache := newRedisCache(address, os.Getenv("REDIS_TEST_PASSWORD"))
	defer cache.client.Close()
	id, _ := newID()
	tree := Tree{ID: id, Recipient: "测试来信", Message: "愿每一个冬天都温暖", Palette: "gold", Photos: []string{"demo-1"}, CreatedAt: time.Now().UTC(), ExpiresAt: time.Now().UTC().Add(time.Hour)}
	defer repo.db.ExecContext(context.Background(), "DELETE FROM winter_trees WHERE id = ?", id)
	defer cache.client.Del(context.Background(), "winter:tree:"+id)
	if err := repo.Put(ctx, tree); err != nil {
		t.Fatal(err)
	}
	loaded, err := repo.Get(ctx, id)
	if err != nil || loaded.Message != tree.Message {
		t.Fatalf("MySQL round trip: %v %#v", err, loaded)
	}
	if err := cache.Set(ctx, loaded); err != nil {
		t.Fatal(err)
	}
	cached, err := cache.Get(ctx, id)
	if err != nil || cached.ID != id {
		t.Fatalf("Redis round trip: %v %#v", err, cached)
	}
}

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type failingCache struct{}

func (failingCache) Get(context.Context, string) (Tree, error) {
	return Tree{}, errors.New("Redis unavailable")
}
func (failingCache) Set(context.Context, Tree) error { return errors.New("Redis unavailable") }

func testAPI(t *testing.T) (*API, http.Handler) {
	t.Helper()
	root := t.TempDir()
	repository, err := newFileRepository(filepath.Join(root, "trees"))
	if err != nil {
		t.Fatal(err)
	}
	api := &API{repository: repository, web: filepath.Join(root, "web"), cache: failingCache{}}
	return api, api.routes()
}
func TestTreeSurvivesRedisFailureAndRepositoryRestart(t *testing.T) {
	api, handler := testAPI(t)
	body := `{"recipient":"特别的你","message":"圣诞快乐，愿每个冬天都温暖。","palette":"gold","photos":["demo-1","demo-2"]}`
	request := httptest.NewRequest("POST", "/api/v1/trees", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != 201 {
		t.Fatalf("create: %d %s", response.Code, response.Body)
	}
	var created Tree
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if !validID(created.ID) {
		t.Fatalf("unguessable ID not generated: %q", created.ID)
	}
	old := api.repository.(*FileRepository)
	reopened, err := newFileRepository(old.directory)
	if err != nil {
		t.Fatal(err)
	}
	api.repository = reopened
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest("GET", "/api/v1/trees/"+created.ID, nil))
	if get.Code != 200 {
		t.Fatalf("read after Redis failure: %d %s", get.Code, get.Body)
	}
	var loaded Tree
	_ = json.Unmarshal(get.Body.Bytes(), &loaded)
	if loaded.Message != created.Message || len(loaded.Photos) != 2 {
		t.Fatal("saved greeting or photos were lost")
	}
}
func TestInvalidAndExpiredTrees(t *testing.T) {
	api, handler := testAPI(t)
	for _, body := range []string{
		`{"recipient":"你","message":"祝福","palette":"unknown","photos":[]}`,
		`{"recipient":"你","message":"祝福","palette":"gold","photos":["../../secret"]}`,
		`{"recipient":"你","message":"祝福","palette":"gold","photos":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}`,
		`{"recipient":"你","message":"` + strings.Repeat("字", 61) + `","palette":"gold","photos":[]}`,
	} {
		request := httptest.NewRequest("POST", "/api/v1/trees", strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != 400 {
			t.Errorf("expected 400, got %d", response.Code)
		}
	}
	id, _ := newID()
	expired := Tree{ID: id, Recipient: "你", Message: "过期的来信", Palette: "gold", ExpiresAt: time.Now().Add(-time.Hour)}
	if err := api.repository.Put(context.Background(), expired); err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest("GET", "/api/v1/trees/"+id, nil))
	if response.Code != 404 {
		t.Fatalf("expired tree returned %d", response.Code)
	}
}
func uploadRequest(t *testing.T, payload []byte, name string) *http.Request {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("photo", name)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write(payload)
	_ = writer.Close()
	request := httptest.NewRequest("POST", "/api/v1/photos", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	return request
}
func TestPhotoUploadValidatesContentAndCanBeShared(t *testing.T) {
	_, handler := testAPI(t)
	var payload bytes.Buffer
	if err := png.Encode(&payload, image.NewRGBA(image.Rect(0, 0, 40, 50))); err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, uploadRequest(t, payload.Bytes(), "../../photo.png"))
	if response.Code != 201 {
		t.Fatalf("upload: %d %s", response.Code, response.Body)
	}
	var photo struct {
		ID  string `json:"id"`
		URL string `json:"url"`
	}
	_ = json.Unmarshal(response.Body.Bytes(), &photo)
	if !validID(photo.ID) {
		t.Fatal("photo path was not replaced with a random ID")
	}
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest("GET", photo.URL, nil))
	if get.Code != 200 || !bytes.Equal(get.Body.Bytes(), payload.Bytes()) {
		t.Fatal("uploaded image did not survive a read")
	}
	invalid := httptest.NewRecorder()
	handler.ServeHTTP(invalid, uploadRequest(t, []byte("not an image"), "fake.png"))
	if invalid.Code != 400 {
		t.Fatalf("invalid image accepted: %d", invalid.Code)
	}
	tooLarge := httptest.NewRecorder()
	handler.ServeHTTP(tooLarge, uploadRequest(t, make([]byte, maxPhotoBytes+1), "large.jpg"))
	if tooLarge.Code != 413 {
		t.Fatalf("oversized image returned %d", tooLarge.Code)
	}
}

func TestCloudSDKBinaryPhotoRoundTrip(t *testing.T) {
	_, handler := testAPI(t)
	var imageData bytes.Buffer
	if err := png.Encode(&imageData, image.NewRGBA(image.Rect(0, 0, 25, 30))); err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("POST", "/api/v1/photos/raw", bytes.NewReader(imageData.Bytes()))
	request.Header.Set("Content-Type", "application/octet-stream")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != 201 {
		t.Fatalf("cloud upload failed: %d %s", response.Code, response.Body)
	}
	var photo struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(response.Body.Bytes(), &photo)
	result := httptest.NewRecorder()
	handler.ServeHTTP(result, httptest.NewRequest("GET", "/api/v1/photos/"+photo.ID, nil))
	if result.Code != 200 || result.Header().Get("Content-Type") != "image/png" || !bytes.Equal(imageData.Bytes(), result.Body.Bytes()) {
		t.Fatal("cloud photo bytes or MIME type changed")
	}
}

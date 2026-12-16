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

func uploadAudioRequest(t *testing.T, payload []byte, name string) *http.Request {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("audio", name)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write(payload)
	_ = writer.Close()
	request := httptest.NewRequest("POST", "/api/v1/audio", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	return request
}

func TestCustomAudioUploadValidationAndTreeRoundTrip(t *testing.T) {
	_, handler := testAPI(t)
	payload := []byte("ID3\x04\x00\x00\x00\x00\x00\x00test-audio")
	upload := httptest.NewRecorder()
	handler.ServeHTTP(upload, uploadAudioRequest(t, payload, "winter.mp3"))
	if upload.Code != 201 {
		t.Fatalf("audio upload: %d %s", upload.Code, upload.Body)
	}
	var stored struct {
		ID   string `json:"id"`
		MIME string `json:"mime"`
	}
	if err := json.Unmarshal(upload.Body.Bytes(), &stored); err != nil {
		t.Fatal(err)
	}
	if !validID(stored.ID) || stored.MIME != "audio/mpeg" {
		t.Fatalf("unexpected audio metadata: %#v", stored)
	}
	read := httptest.NewRecorder()
	handler.ServeHTTP(read, httptest.NewRequest("GET", "/api/v1/audio/"+stored.ID, nil))
	if read.Code != 200 || read.Header().Get("Content-Type") != "audio/mpeg" || !bytes.Equal(read.Body.Bytes(), payload) {
		t.Fatal("uploaded audio bytes or MIME type changed")
	}
	rangeRequest := httptest.NewRequest("GET", "/api/v1/audio/"+stored.ID, nil)
	rangeRequest.Header.Set("Range", "bytes=0-3")
	rangeResponse := httptest.NewRecorder()
	handler.ServeHTTP(rangeResponse, rangeRequest)
	if rangeResponse.Code != 206 || !bytes.Equal(rangeResponse.Body.Bytes(), payload[:4]) {
		t.Fatal("audio range requests must support mobile media playback")
	}
	invalid := httptest.NewRecorder()
	handler.ServeHTTP(invalid, uploadAudioRequest(t, []byte("not audio"), "fake.mp3"))
	if invalid.Code != 400 {
		t.Fatalf("invalid audio accepted: %d", invalid.Code)
	}
	tooLarge := httptest.NewRecorder()
	handler.ServeHTTP(tooLarge, uploadAudioRequest(t, make([]byte, maxAudioBytes+1), "large.mp3"))
	if tooLarge.Code != 413 {
		t.Fatalf("oversized audio returned %d", tooLarge.Code)
	}
	treeBody := `{"recipient":"特别的你","message":"圣诞快乐","palette":"gold","photos":["demo-1"],"music":"` + stored.ID + `","music_name":"winter.mp3"}`
	create := httptest.NewRecorder()
	request := httptest.NewRequest("POST", "/api/v1/trees", strings.NewReader(treeBody))
	request.Header.Set("Content-Type", "application/json")
	handler.ServeHTTP(create, request)
	if create.Code != 201 {
		t.Fatalf("tree with music: %d %s", create.Code, create.Body)
	}
	var tree Tree
	if err := json.Unmarshal(create.Body.Bytes(), &tree); err != nil {
		t.Fatal(err)
	}
	loaded := httptest.NewRecorder()
	handler.ServeHTTP(loaded, httptest.NewRequest("GET", "/api/v1/trees/"+tree.ID, nil))
	var shared Tree
	if loaded.Code != 200 || json.Unmarshal(loaded.Body.Bytes(), &shared) != nil || shared.Music != stored.ID || shared.MusicName != "winter.mp3" {
		t.Fatal("shared tree did not retain its custom music")
	}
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

func TestCloudSDKBinaryAudioRoundTrip(t *testing.T) {
	_, handler := testAPI(t)
	payload := []byte("RIFF\x00\x00\x00\x00WAVEfmt ")
	request := httptest.NewRequest("POST", "/api/v1/audio/raw", bytes.NewReader(payload))
	request.Header.Set("Content-Type", "application/octet-stream")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != 201 {
		t.Fatalf("cloud audio upload failed: %d %s", response.Code, response.Body)
	}
	var audio struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &audio); err != nil {
		t.Fatal(err)
	}
	result := httptest.NewRecorder()
	handler.ServeHTTP(result, httptest.NewRequest("GET", "/api/v1/audio/"+audio.ID, nil))
	if result.Code != 200 || result.Header().Get("Content-Type") != "audio/wav" || !bytes.Equal(payload, result.Body.Bytes()) {
		t.Fatal("cloud audio bytes or MIME type changed")
	}
}

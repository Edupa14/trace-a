package httpclient

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

type SavedRequest struct {
	ID      string            `json:"id"`
	Name    string            `json:"name"`
	Method  string            `json:"method"`
	URL     string            `json:"url"`
	Headers map[string]string `json:"headers"`
	Body    string            `json:"body"`
	SavedAt time.Time         `json:"saved_at"`
}

type HistoryEntry struct {
	ID         string            `json:"id"`
	Method     string            `json:"method"`
	URL        string            `json:"url"`
	Headers    map[string]string `json:"headers"`
	Body       string            `json:"body"`
	Status     int               `json:"status"`
	Response   string            `json:"response"`
	DurationMS float64           `json:"duration_ms"`
	SentAt     time.Time         `json:"sent_at"`
	TraceID    string            `json:"trace_id,omitempty"`
}

type Store struct {
	mu      sync.Mutex
	path    string
	Saved   []SavedRequest `json:"saved"`
	History []HistoryEntry `json:"history"`
}

func NewStore(path string) *Store {
	s := &Store{path: path}
	s.load()
	return s
}

func (s *Store) load() {
	data, err := os.ReadFile(s.path)
	if err != nil {
		return
	}
	json.Unmarshal(data, s)
}

func (s *Store) save() {
	data, _ := json.MarshalIndent(s, "", "  ")
	os.WriteFile(s.path, data, 0644)
}

func (s *Store) SaveRequest(r SavedRequest) SavedRequest {
	s.mu.Lock()
	defer s.mu.Unlock()
	if r.ID == "" {
		r.ID = fmt.Sprintf("%d", time.Now().UnixNano())
	}
	r.SavedAt = time.Now()
	// Update if exists
	for i, existing := range s.Saved {
		if existing.ID == r.ID {
			s.Saved[i] = r
			s.save()
			return r
		}
	}
	s.Saved = append([]SavedRequest{r}, s.Saved...)
	s.save()
	return r
}

func (s *Store) DeleteSaved(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, r := range s.Saved {
		if r.ID == id {
			s.Saved = append(s.Saved[:i], s.Saved[i+1:]...)
			s.save()
			return
		}
	}
}

func (s *Store) AddHistory(e HistoryEntry) HistoryEntry {
	s.mu.Lock()
	defer s.mu.Unlock()
	const maxHistory = 100
	e.ID = fmt.Sprintf("%d", time.Now().UnixNano())
	s.History = append([]HistoryEntry{e}, s.History...)
	if len(s.History) > maxHistory {
		s.History = s.History[:maxHistory]
	}
	s.save()
	return e
}

func (s *Store) GetSaved() []SavedRequest {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]SavedRequest, len(s.Saved))
	copy(out, s.Saved)
	return out
}

func (s *Store) LinkTrace(historyID, traceID string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.History {
		if s.History[i].ID == historyID {
			s.History[i].TraceID = traceID
			s.save()
			return true
		}
	}
	return false
}

func (s *Store) GetHistory() []HistoryEntry {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]HistoryEntry, len(s.History))
	copy(out, s.History)
	return out
}

// Send performs the HTTP request and records it in history.
func (s *Store) Send(method, url string, headers map[string]string, body string) (*HistoryEntry, error) {
	var bodyReader io.Reader
	if body != "" {
		bodyReader = strings.NewReader(body)
	}

	req, err := http.NewRequest(method, url, bodyReader)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	if body != "" && req.Header.Get("Content-Type") == "" {
		req.Header.Set("Content-Type", "application/json")
	}

	start := time.Now()
	resp, err := http.DefaultClient.Do(req)
	elapsed := float64(time.Since(start)) / float64(time.Millisecond)
	if err != nil {
		return nil, fmt.Errorf("send: %w", err)
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 512*1024))

	entry := HistoryEntry{
		Method:     method,
		URL:        url,
		Headers:    headers,
		Body:       body,
		Status:     resp.StatusCode,
		Response:   string(respBody),
		DurationMS: elapsed,
		SentAt:     time.Now(),
	}
	saved := s.AddHistory(entry)
	return &saved, nil
}

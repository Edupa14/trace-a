package store

import (
	"encoding/json"
	"log"
	"os"
	"sync"
	"time"
)

const maxTraces = 500

type Store struct {
	mu       sync.RWMutex
	traces   map[string]*Trace
	order    []string
	filePath string
	dirty    bool
}

type Trace struct {
	TraceID     string    `json:"trace_id"`
	ServiceName string    `json:"service_name"`
	RootOp      string    `json:"root_op"`
	StartTime   time.Time `json:"start_time"`
	DurationMS  float64   `json:"duration_ms"`
	SpanCount   int       `json:"span_count"`
	DBSpanCount int       `json:"db_span_count"`
	Spans       []*Span   `json:"spans,omitempty"`
}

type Span struct {
	SpanID        string                 `json:"span_id"`
	ParentSpanID  string                 `json:"parent_span_id,omitempty"`
	TraceID       string                 `json:"trace_id"`
	Name          string                 `json:"name"`
	ServiceName   string                 `json:"service_name"`
	StartTime     time.Time              `json:"start_time"`
	DurationMS    float64                `json:"duration_ms"`
	Attributes    map[string]interface{} `json:"attributes"`
	StatusCode    int                    `json:"status_code"`
	StatusMessage string                 `json:"status_message"`
	Kind          int                    `json:"kind"`
	IsDB          bool                   `json:"is_db"`
	DBStatement   string                 `json:"db_statement,omitempty"`
	DBAssembled   string                 `json:"db_assembled,omitempty"`
	DBSystem      string                 `json:"db_system,omitempty"`
	DBParams      []string               `json:"db_params,omitempty"`
}

func New(filePath string) *Store {
	s := &Store{
		filePath: filePath,
		traces:   make(map[string]*Trace),
		order:    make([]string, 0, maxTraces),
	}
	if filePath != "" {
		s.load()
		go s.autosave()
	}
	return s
}

func (s *Store) load() {
	data, err := os.ReadFile(s.filePath)
	if err != nil {
		return // file doesn't exist yet, that's fine
	}
	var traces []*Trace
	if err := json.Unmarshal(data, &traces); err != nil {
		log.Printf("store: failed to load traces: %v", err)
		return
	}
	for _, tr := range traces {
		s.traces[tr.TraceID] = tr
		s.order = append(s.order, tr.TraceID)
	}
	log.Printf("store: loaded %d traces from %s", len(traces), s.filePath)
}

func (s *Store) save() {
	s.mu.RLock()
	traces := make([]*Trace, 0, len(s.order))
	for i := len(s.order) - 1; i >= 0; i-- {
		traces = append(traces, s.traces[s.order[i]])
	}
	s.mu.RUnlock()

	data, err := json.Marshal(traces)
	if err != nil {
		log.Printf("store: marshal error: %v", err)
		return
	}
	if err := os.WriteFile(s.filePath, data, 0644); err != nil {
		log.Printf("store: write error: %v", err)
	}
}

func (s *Store) autosave() {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		s.mu.Lock()
		dirty := s.dirty
		s.dirty = false
		s.mu.Unlock()
		if dirty {
			s.save()
		}
	}
}

func (s *Store) AddSpan(span *Span) {
	s.mu.Lock()
	defer s.mu.Unlock()

	tr, exists := s.traces[span.TraceID]
	if !exists {
		if len(s.order) >= maxTraces {
			oldest := s.order[0]
			s.order = s.order[1:]
			delete(s.traces, oldest)
		}
		tr = &Trace{
			TraceID:     span.TraceID,
			ServiceName: span.ServiceName,
			StartTime:   span.StartTime,
			Spans:       make([]*Span, 0, 8),
		}
		s.traces[span.TraceID] = tr
		s.order = append(s.order, span.TraceID)
	}

	tr.Spans = append(tr.Spans, span)
	tr.SpanCount++
	if span.IsDB {
		tr.DBSpanCount++
	}
	if span.ParentSpanID == "" || span.StartTime.Before(tr.StartTime) {
		tr.StartTime = span.StartTime
		tr.RootOp = span.Name
		if span.ServiceName != "" {
			tr.ServiceName = span.ServiceName
		}
	}
	var maxEnd time.Time
	for _, sp := range tr.Spans {
		end := sp.StartTime.Add(time.Duration(sp.DurationMS * float64(time.Millisecond)))
		if end.After(maxEnd) {
			maxEnd = end
		}
	}
	tr.DurationMS = float64(maxEnd.Sub(tr.StartTime)) / float64(time.Millisecond)
	s.dirty = true
}

func (s *Store) List() []*Trace {
	s.mu.RLock()
	defer s.mu.RUnlock()
	result := make([]*Trace, 0, len(s.order))
	for i := len(s.order) - 1; i >= 0; i-- {
		tr := s.traces[s.order[i]]
		result = append(result, &Trace{
			TraceID:     tr.TraceID,
			ServiceName: tr.ServiceName,
			RootOp:      tr.RootOp,
			StartTime:   tr.StartTime,
			DurationMS:  tr.DurationMS,
			SpanCount:   tr.SpanCount,
			DBSpanCount: tr.DBSpanCount,
		})
	}
	return result
}

func (s *Store) Get(traceID string) (*Trace, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	tr, ok := s.traces[traceID]
	return tr, ok
}

func (s *Store) Clear() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.traces = make(map[string]*Trace)
	s.order = make([]string, 0, maxTraces)
	s.dirty = true
}

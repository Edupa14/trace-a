package collections

import (
	"encoding/json"
	"fmt"
	"os"
	"sync"
	"time"
)

type RequestItem struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Method      string            `json:"method"`
	URL         string            `json:"url"`
	Headers     map[string]string `json:"headers"`
	Body        string            `json:"body"`
	Description string            `json:"description,omitempty"`
}

type Collection struct {
	ID          string        `json:"id"`
	Name        string        `json:"name"`
	ProjectName string        `json:"project_name"`
	Items       []RequestItem `json:"items"`
	CreatedAt   time.Time     `json:"created_at"`
}

type Store struct {
	mu          sync.Mutex
	path        string
	Collections []Collection `json:"collections"`
}

func NewStore(path string) *Store {
	s := &Store{path: path, Collections: []Collection{}}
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

func (s *Store) List(projectName string) []Collection {
	s.mu.Lock()
	defer s.mu.Unlock()
	if projectName == "" {
		out := make([]Collection, len(s.Collections))
		copy(out, s.Collections)
		return out
	}
	var out []Collection
	for _, c := range s.Collections {
		if c.ProjectName == projectName {
			out = append(out, c)
		}
	}
	return out
}

func (s *Store) Create(name, projectName string) Collection {
	s.mu.Lock()
	defer s.mu.Unlock()
	c := Collection{
		ID:          fmt.Sprintf("%d", time.Now().UnixNano()),
		Name:        name,
		ProjectName: projectName,
		Items:       []RequestItem{},
		CreatedAt:   time.Now(),
	}
	s.Collections = append(s.Collections, c)
	s.save()
	return c
}

func (s *Store) Update(id, name string) (Collection, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.Collections {
		if s.Collections[i].ID == id {
			s.Collections[i].Name = name
			s.save()
			return s.Collections[i], true
		}
	}
	return Collection{}, false
}

func (s *Store) Delete(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, c := range s.Collections {
		if c.ID == id {
			s.Collections = append(s.Collections[:i], s.Collections[i+1:]...)
			s.save()
			return true
		}
	}
	return false
}

func (s *Store) AddItem(collectionID string, item RequestItem) (Collection, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.Collections {
		if s.Collections[i].ID == collectionID {
			item.ID = fmt.Sprintf("%d", time.Now().UnixNano())
			s.Collections[i].Items = append(s.Collections[i].Items, item)
			s.save()
			return s.Collections[i], true
		}
	}
	return Collection{}, false
}

func (s *Store) UpdateItem(collectionID, itemID string, updated RequestItem) (Collection, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.Collections {
		if s.Collections[i].ID == collectionID {
			for j := range s.Collections[i].Items {
				if s.Collections[i].Items[j].ID == itemID {
					updated.ID = itemID
					s.Collections[i].Items[j] = updated
					s.save()
					return s.Collections[i], true
				}
			}
		}
	}
	return Collection{}, false
}

func (s *Store) DeleteItem(collectionID, itemID string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.Collections {
		if s.Collections[i].ID == collectionID {
			for j, item := range s.Collections[i].Items {
				if item.ID == itemID {
					s.Collections[i].Items = append(s.Collections[i].Items[:j], s.Collections[i].Items[j+1:]...)
					s.save()
					return true
				}
			}
		}
	}
	return false
}

// Import creates a collection from an external source (Postman, OpenAPI).
func (s *Store) Import(c Collection) Collection {
	s.mu.Lock()
	defer s.mu.Unlock()
	c.ID = fmt.Sprintf("%d", time.Now().UnixNano())
	c.CreatedAt = time.Now()
	for i := range c.Items {
		c.Items[i].ID = fmt.Sprintf("%d%d", time.Now().UnixNano(), i)
	}
	s.Collections = append(s.Collections, c)
	s.save()
	return c
}

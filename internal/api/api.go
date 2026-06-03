package api

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"strings"

	"github.com/edupa/trace-a/internal/collections"
	"github.com/edupa/trace-a/internal/httpclient"
	"github.com/edupa/trace-a/internal/projects"
	"github.com/edupa/trace-a/internal/store"
)

type Handler struct {
	store       *store.Store
	projects    *projects.Manager
	httpClient  *httpclient.Store
	cols        *collections.Store
	grpcAddr    string
	configPath  string
	webFS       fs.FS
}

func New(s *store.Store, pm *projects.Manager, hc *httpclient.Store, cols *collections.Store, grpcAddr, configPath string, webFS fs.FS) *Handler {
	return &Handler{store: s, projects: pm, httpClient: hc, cols: cols, grpcAddr: grpcAddr, configPath: configPath, webFS: webFS}
}

func (h *Handler) Routes() http.Handler {
	mux := http.NewServeMux()

	// Traces
	mux.HandleFunc("/api/traces", h.handleTraces)
	mux.HandleFunc("/api/traces/", h.handleTrace)

	// Projects
	mux.HandleFunc("/api/projects", h.handleProjects)
	mux.HandleFunc("/api/projects/", h.handleProject)
	mux.HandleFunc("/api/config", h.handleConfig)

	// Collections
	mux.HandleFunc("/api/collections", h.handleCollections)
	mux.HandleFunc("/api/collections/import", h.handleCollectionsImport)
	mux.HandleFunc("/api/collections/", h.handleCollection)

	// HTTP client
	mux.HandleFunc("/api/http/send", h.handleSend)
	mux.HandleFunc("/api/http/saved", h.handleSaved)
	mux.HandleFunc("/api/http/saved/", h.handleSavedItem)
	mux.HandleFunc("/api/http/history", h.handleHistory)
	mux.HandleFunc("/api/http/history/", h.handleHistoryItem)

	// SPA fallback: assets from embedded FS, unknown paths → index.html
	fileServer := http.FileServer(http.FS(h.webFS))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" && strings.Contains(r.URL.Path, ".") {
			fileServer.ServeHTTP(w, r)
			return
		}
		data, err := fs.ReadFile(h.webFS, "index.html")
		if err != nil {
			http.Error(w, "index.html not found", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(data)
	})
	return cors(mux)
}

// ── Traces ───────────────────────────────────────────────────────────────────

func (h *Handler) handleTraces(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, h.store.List())
	case http.MethodDelete:
		h.store.Clear()
		w.WriteHeader(http.StatusNoContent)
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *Handler) handleTrace(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/traces/")
	tr, ok := h.store.Get(id)
	if !ok {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	writeJSON(w, tr)
}

// ── Projects ─────────────────────────────────────────────────────────────────

func (h *Handler) handleProjects(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, h.projects.List())
	case http.MethodPost:
		var p projects.ProjectConfig
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if err := h.projects.UpsertProject(p, h.configPath); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, h.projects.List())
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *Handler) handleConfig(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, h.projects.GetConfig())
	case http.MethodPatch:
		var body struct {
			ProjectsDir string                       `json:"projects_dir"`
			Envs        map[string]map[string]string `json:"envs"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if body.ProjectsDir != "" {
			if err := h.projects.UpdateProjectsDir(body.ProjectsDir, h.configPath); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
		}
		if body.Envs != nil {
			if err := h.projects.UpdateGlobalEnvs(body.Envs, h.configPath); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
		}
		writeJSON(w, h.projects.GetConfig())
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *Handler) handleProject(w http.ResponseWriter, r *http.Request) {
	// /api/projects/{name}/{action}
	path := strings.TrimPrefix(r.URL.Path, "/api/projects/")
	parts := strings.SplitN(path, "/", 2)
	name := parts[0]
	action := ""
	if len(parts) == 2 {
		action = parts[1]
	}

	switch action {
	case "":
		if r.Method == http.MethodDelete {
			if err := h.projects.DeleteProject(name, h.configPath); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return

	case "start":
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		env := r.URL.Query().Get("env")
		if env == "" {
			env = "local"
		}
		if err := h.projects.Start(name, env, h.grpcAddr); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)

	case "stop":
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if err := h.projects.Stop(name); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)

	case "logs":
		// SSE stream
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		snap, ch, cancel, err := h.projects.Subscribe(name)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		defer cancel()

		flusher, ok := w.(http.Flusher)
		if !ok {
			http.Error(w, "streaming not supported", http.StatusInternalServerError)
			return
		}

		sendLine := func(line projects.LogLine) {
			data, _ := json.Marshal(line)
			fmt.Fprintf(w, "data: %s\n\n", data)
			flusher.Flush()
		}

		for _, line := range snap {
			sendLine(line)
		}

		for {
			select {
			case line, ok := <-ch:
				if !ok {
					return
				}
				sendLine(line)
			case <-r.Context().Done():
				return
			}
		}

	default:
		http.Error(w, "unknown action", http.StatusNotFound)
	}
}

// ── HTTP Client ───────────────────────────────────────────────────────────────

func (h *Handler) handleSend(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		Method  string            `json:"method"`
		URL     string            `json:"url"`
		Headers map[string]string `json:"headers"`
		Body    string            `json:"body"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	entry, err := h.httpClient.Send(req.Method, req.URL, req.Headers, req.Body)
	if err != nil {
		writeJSON(w, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, entry)
}

func (h *Handler) handleSaved(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, h.httpClient.GetSaved())
	case http.MethodPost:
		var req httpclient.SavedRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, h.httpClient.SaveRequest(req))
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *Handler) handleSavedItem(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/http/saved/")
	if r.Method == http.MethodDelete {
		h.httpClient.DeleteSaved(id)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
}

func (h *Handler) handleHistory(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, h.httpClient.GetHistory())
}

func (h *Handler) handleHistoryItem(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPatch {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	id := strings.TrimPrefix(r.URL.Path, "/api/http/history/")
	var body struct {
		TraceID string `json:"trace_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if !h.httpClient.LinkTrace(id, body.TraceID) {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Collections ──────────────────────────────────────────────────────────────

func (h *Handler) handleCollections(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		project := r.URL.Query().Get("project")
		writeJSON(w, h.cols.List(project))
	case http.MethodPost:
		var body struct {
			Name        string `json:"name"`
			ProjectName string `json:"project_name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		writeJSON(w, h.cols.Create(body.Name, body.ProjectName))
	default:
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *Handler) handleCollectionsImport(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var col collections.Collection
	if err := json.NewDecoder(r.Body).Decode(&col); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	writeJSON(w, h.cols.Import(col))
}

func (h *Handler) handleCollection(w http.ResponseWriter, r *http.Request) {
	// /api/collections/:id  or  /api/collections/:id/items  or  /api/collections/:id/items/:itemId
	path := strings.TrimPrefix(r.URL.Path, "/api/collections/")
	parts := strings.SplitN(path, "/", 3)
	colID := parts[0]

	// Collection-level operations
	if len(parts) == 1 {
		switch r.Method {
		case http.MethodPut:
			var body struct{ Name string `json:"name"` }
			json.NewDecoder(r.Body).Decode(&body)
			if c, ok := h.cols.Update(colID, body.Name); ok {
				writeJSON(w, c)
			} else {
				http.Error(w, "not found", http.StatusNotFound)
			}
		case http.MethodDelete:
			if !h.cols.Delete(colID) {
				http.Error(w, "not found", http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusNoContent)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
		return
	}

	// /api/collections/:id/items
	if len(parts) >= 2 && parts[1] == "items" {
		if len(parts) == 2 {
			// POST new item
			if r.Method != http.MethodPost {
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			var item collections.RequestItem
			if err := json.NewDecoder(r.Body).Decode(&item); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			if c, ok := h.cols.AddItem(colID, item); ok {
				writeJSON(w, c)
			} else {
				http.Error(w, "collection not found", http.StatusNotFound)
			}
			return
		}
		// /api/collections/:id/items/:itemId
		itemID := parts[2]
		switch r.Method {
		case http.MethodPut:
			var item collections.RequestItem
			json.NewDecoder(r.Body).Decode(&item)
			if c, ok := h.cols.UpdateItem(colID, itemID, item); ok {
				writeJSON(w, c)
			} else {
				http.Error(w, "not found", http.StatusNotFound)
			}
		case http.MethodDelete:
			if !h.cols.DeleteItem(colID, itemID) {
				http.Error(w, "not found", http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusNoContent)
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	}
}

// ── helpers ───────────────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}


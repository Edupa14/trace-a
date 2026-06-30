package projects

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"os/exec"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"
)

const maxLogLines = 500

type Status string

const (
	StatusStopped Status = "stopped"
	StatusRunning Status = "running"
	StatusError   Status = "error"
)

type LogLine struct {
	Time    time.Time `json:"time"`
	Text    string    `json:"text"`
	IsError bool      `json:"is_error"`
}

type process struct {
	mu      sync.Mutex
	cmd     *exec.Cmd
	env     string
	started time.Time
	logs    []LogLine
	subs    []chan LogLine
	done    chan struct{}
}

func (p *process) addLog(line LogLine) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.logs) >= maxLogLines {
		p.logs = p.logs[1:]
	}
	p.logs = append(p.logs, line)
	for _, ch := range p.subs {
		select {
		case ch <- line:
		default:
		}
	}
}

func (p *process) subscribe() ([]LogLine, chan LogLine, func()) {
	p.mu.Lock()
	defer p.mu.Unlock()
	ch := make(chan LogLine, 64)
	p.subs = append(p.subs, ch)
	snapshot := make([]LogLine, len(p.logs))
	copy(snapshot, p.logs)
	cancel := func() {
		p.mu.Lock()
		defer p.mu.Unlock()
		for i, s := range p.subs {
			if s == ch {
				p.subs = append(p.subs[:i], p.subs[i+1:]...)
				break
			}
		}
		close(ch)
	}
	return snapshot, ch, cancel
}

// Manager handles project lifecycle.
type Manager struct {
	mu       sync.RWMutex
	cfg      *Config
	running  map[string]*process // project name → running process
	lastLogs map[string][]LogLine // last logs per project (kept after exit)
}

func NewManager(cfg *Config) *Manager {
	return &Manager{
		lastLogs: make(map[string][]LogLine),
		cfg:     cfg,
		running: make(map[string]*process),
	}
}

type ProjectStatus struct {
	Name    string            `json:"name"`
	Path    string            `json:"path"`
	Port    int               `json:"port"`
	Status  Status            `json:"status"`
	Env     string            `json:"env,omitempty"`
	Started *time.Time        `json:"started,omitempty"`
	Envs    []string          `json:"envs"`
	Cmd     string            `json:"cmd"`
}

func (m *Manager) List() []ProjectStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()

	globalEnvNames := mapKeys(m.cfg.Envs)
	out := make([]ProjectStatus, 0, len(m.cfg.Projects))
	for _, p := range m.cfg.Projects {
		envNames := globalEnvNames
		if len(envNames) == 0 {
			envNames = envKeys(p.Envs) // fallback if no globals defined
		}
		ps := ProjectStatus{
			Name: p.Name,
			Path: p.Path,
			Port: m.resolvePort(p),
			Cmd:  p.Cmd,
			Envs: envNames,
		}
		if proc, ok := m.running[p.Name]; ok {
			select {
			case <-proc.done:
				// process has exited
				delete(m.running, p.Name)
				ps.Status = StatusStopped
			default:
				// process is still running
				ps.Status = StatusRunning
				ps.Env = proc.env
				t := proc.started
				ps.Started = &t
			}
		} else {
			ps.Status = StatusStopped
		}
		out = append(out, ps)
	}
	return out
}

func (m *Manager) Start(name, env, otlpAddr string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	cfg := m.projectConfig(name)
	if cfg == nil {
		return fmt.Errorf("project %q not found", name)
	}
	if _, ok := m.running[name]; ok {
		return fmt.Errorf("project %q already running", name)
	}

	parts := strings.Fields(cfg.Cmd)
	if len(parts) == 0 {
		return fmt.Errorf("empty cmd for project %q", name)
	}

	cmd := exec.Command(parts[0], parts[1:]...)
	cmd.Dir = cfg.Path
	// Create new process group so we can kill all child processes
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}

	// Merge: global env vars → project-specific vars (project overrides global)
	merged := make(map[string]string)
	if globalVars, ok := m.cfg.Envs[env]; ok {
		for k, v := range globalVars {
			merged[k] = v
		}
	}
	if projectVars, ok := cfg.Envs[env]; ok {
		for k, v := range projectVars {
			merged[k] = v
		}
	}

	environ := os.Environ()
	for k, v := range merged {
		environ = append(environ, k+"="+v)
	}
	if otlpAddr != "" {
		environ = append(environ, "ENDPOINT_COLLECTOR_OTLP="+otlpAddr)
	}
	cmd.Env = environ

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return err
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start %q: %w", name, err)
	}

	proc := &process{
		cmd:     cmd,
		env:     env,
		started: time.Now(),
		done:    make(chan struct{}),
	}
	m.running[name] = proc

	streamLines := func(r io.Reader, isErr bool) {
		sc := bufio.NewScanner(r)
		for sc.Scan() {
			proc.addLog(LogLine{Time: time.Now(), Text: sc.Text(), IsError: isErr})
		}
	}
	go streamLines(stdout, false)
	go streamLines(stderr, true)
	go func() {
		cmd.Wait()
		close(proc.done)
		m.mu.Lock()
		// Preserve logs so the UI can show why the process crashed
		proc.mu.Lock()
		m.lastLogs[name] = append([]LogLine(nil), proc.logs...)
		proc.mu.Unlock()
		delete(m.running, name)
		m.mu.Unlock()
	}()

	return nil
}

func (m *Manager) Stop(name string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	proc, ok := m.running[name]
	if !ok {
		return fmt.Errorf("project %q is not running", name)
	}
	// Kill entire process group (includes all child processes created by go run)
	if proc.cmd.Process != nil {
		syscall.Kill(-proc.cmd.Process.Pid, syscall.SIGKILL)
	}
	return nil
}

// Subscribe returns past logs and a live channel. Call cancel when done.
// If the project is not running, returns the last known logs (read-only, no live channel).
func (m *Manager) Subscribe(name string) ([]LogLine, chan LogLine, func(), error) {
	m.mu.RLock()
	proc, ok := m.running[name]
	last := m.lastLogs[name]
	m.mu.RUnlock()
	if !ok {
		if len(last) > 0 {
			// Return last known logs; closed channel signals no more data
			ch := make(chan LogLine)
			close(ch)
			return last, ch, func() {}, nil
		}
		return nil, nil, nil, fmt.Errorf("project %q is not running", name)
	}
	snap, ch, cancel := proc.subscribe()
	return snap, ch, cancel, nil
}

func (m *Manager) GetConfig() *Config {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.cfg
}

func (m *Manager) UpsertProject(p ProjectConfig, configPath string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range m.cfg.Projects {
		if m.cfg.Projects[i].Name == p.Name {
			m.cfg.Projects[i] = p
			return SaveConfig(configPath, m.cfg)
		}
	}
	m.cfg.Projects = append(m.cfg.Projects, p)
	return SaveConfig(configPath, m.cfg)
}

func (m *Manager) DeleteProject(name, configPath string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range m.cfg.Projects {
		if m.cfg.Projects[i].Name == name {
			m.cfg.Projects = append(m.cfg.Projects[:i], m.cfg.Projects[i+1:]...)
			return SaveConfig(configPath, m.cfg)
		}
	}
	return fmt.Errorf("project %q not found", name)
}

func (m *Manager) UpdateProjectsDir(dir, configPath string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.cfg.ProjectsDir = dir
	return SaveConfig(configPath, m.cfg)
}

func (m *Manager) UpdateGlobalEnvs(envs map[string]map[string]string, configPath string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.cfg.Envs = envs
	return SaveConfig(configPath, m.cfg)
}

func (m *Manager) GlobalEnvs() map[string]map[string]string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.cfg.Envs
}

// resolvePort returns the project port, resolving port_env from global envs if configured.
func (m *Manager) resolvePort(p ProjectConfig) int {
	if p.PortEnv == "" {
		return p.Port
	}
	// Look for the variable in all defined global environments
	for _, vars := range m.cfg.Envs {
		if val, ok := vars[p.PortEnv]; ok && val != "" {
			var port int
			if _, err := fmt.Sscanf(val, "%d", &port); err == nil && port > 0 {
				return port
			}
		}
	}
	// Also check project-level envs
	for _, vars := range p.Envs {
		if val, ok := vars[p.PortEnv]; ok && val != "" {
			var port int
			if _, err := fmt.Sscanf(val, "%d", &port); err == nil && port > 0 {
				return port
			}
		}
	}
	return p.Port
}

func (m *Manager) projectConfig(name string) *ProjectConfig {
	for i := range m.cfg.Projects {
		if m.cfg.Projects[i].Name == name {
			return &m.cfg.Projects[i]
		}
	}
	return nil
}

func envKeys(m map[string]map[string]string) []string {
	return mapKeys(m)
}

func mapKeys(m map[string]map[string]string) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

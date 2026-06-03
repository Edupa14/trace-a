package projects

import (
	"fmt"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
)

type Config struct {
	ProjectsDir string                       `yaml:"projects_dir" json:"projects_dir"`
	Envs        map[string]map[string]string `yaml:"envs"         json:"envs"`
	Projects    []ProjectConfig              `yaml:"projects"     json:"projects"`
}

type ProjectConfig struct {
	Name    string                       `yaml:"name"     json:"name"`
	Path    string                       `yaml:"path"     json:"path"`
	Cmd     string                       `yaml:"cmd"      json:"cmd"`
	Port    int                          `yaml:"port"     json:"port"`
	PortEnv string                       `yaml:"port_env" json:"port_env,omitempty"`
	Envs    map[string]map[string]string `yaml:"envs"     json:"envs"`
}

func LoadConfig(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read config: %w", err)
	}
	var cfg Config
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}
	for i := range cfg.Projects {
		cfg.Projects[i].Path = expandHome(cfg.Projects[i].Path)
	}
	cfg.ProjectsDir = expandHome(cfg.ProjectsDir)
	return &cfg, nil
}

func SaveConfig(path string, cfg *Config) error {
	data, err := yaml.Marshal(cfg)
	if err != nil {
		return fmt.Errorf("marshal config: %w", err)
	}
	return os.WriteFile(path, data, 0644)
}

func expandHome(p string) string {
	if len(p) >= 2 && p[:2] == "~/" {
		home, _ := os.UserHomeDir()
		return filepath.Join(home, p[2:])
	}
	return p
}

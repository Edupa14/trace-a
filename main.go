package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"

	"github.com/edupa/trace-a/internal/api"
	"github.com/edupa/trace-a/internal/collector"
	"github.com/edupa/trace-a/internal/collections"
	"github.com/edupa/trace-a/internal/httpclient"
	"github.com/edupa/trace-a/internal/projects"
	"github.com/edupa/trace-a/internal/store"
	coltracev1 "go.opentelemetry.io/proto/otlp/collector/trace/v1"
	"google.golang.org/grpc"
)

//go:embed all:web/dist
var webDist embed.FS

func main() {
	grpcAddr := envOr("GRPC_ADDR", ":4317")
	httpAddr := envOr("HTTP_ADDR", ":8081")
	configPath := envOr("PROJECTS_CONFIG", "projects.yaml")
	requestsPath := envOr("REQUESTS_FILE", ".requests.json")
	tracesFile := envOr("TRACES_FILE", ".traces.json")

	s := store.New(tracesFile)

	var pm *projects.Manager
	if cfg, err := projects.LoadConfig(configPath); err == nil {
		pm = projects.NewManager(cfg)
	} else {
		log.Printf("projects config not loaded (%v) — create %s to enable projects panel", err, configPath)
		pm = projects.NewManager(&projects.Config{})
	}

	hc := httpclient.NewStore(requestsPath)
	cols := collections.NewStore(envOr("COLLECTIONS_FILE", ".collections.json"))

	// Serve frontend from embedded web/dist
	webFS, err := fs.Sub(webDist, "web/dist")
	if err != nil {
		log.Fatalf("embed: %v", err)
	}

	lis, err := net.Listen("tcp", grpcAddr)
	if err != nil {
		log.Fatalf("grpc listen: %v", err)
	}
	grpcServer := grpc.NewServer()
	coltracev1.RegisterTraceServiceServer(grpcServer, collector.New(s))

	go func() {
		log.Printf("OTLP gRPC listening on %s", grpcAddr)
		if err := grpcServer.Serve(lis); err != nil {
			log.Fatalf("grpc serve: %v", err)
		}
	}()

	h := api.New(s, pm, hc, cols, "localhost"+grpcAddr, configPath, webFS)
	fmt.Printf("\ntrace-a\n  OTLP  → %s\n  UI    → http://localhost%s\n\n", grpcAddr, httpAddr)
	if err := http.ListenAndServe(httpAddr, h.Routes()); err != nil {
		log.Fatalf("http serve: %v", err)
	}
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

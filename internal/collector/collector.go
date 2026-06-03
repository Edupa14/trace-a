package collector

import (
	"context"
	"encoding/hex"
	"time"

	"github.com/edupa/trace-a/internal/sqlbuilder"
	"github.com/edupa/trace-a/internal/store"
	coltracev1 "go.opentelemetry.io/proto/otlp/collector/trace/v1"
	commonv1 "go.opentelemetry.io/proto/otlp/common/v1"
	tracev1 "go.opentelemetry.io/proto/otlp/trace/v1"
)

type TraceCollector struct {
	coltracev1.UnimplementedTraceServiceServer
	store *store.Store
}

func New(s *store.Store) *TraceCollector {
	return &TraceCollector{store: s}
}

func (c *TraceCollector) Export(_ context.Context, req *coltracev1.ExportTraceServiceRequest) (*coltracev1.ExportTraceServiceResponse, error) {
	for _, rs := range req.ResourceSpans {
		serviceName := resourceServiceName(rs.Resource)
		for _, ss := range rs.ScopeSpans {
			for _, sp := range ss.Spans {
				c.store.AddSpan(convertSpan(sp, serviceName))
			}
		}
	}
	return &coltracev1.ExportTraceServiceResponse{}, nil
}

func convertSpan(sp *tracev1.Span, serviceName string) *store.Span {
	attrs := attrsToMap(sp.Attributes)

	startTime := time.Unix(0, int64(sp.StartTimeUnixNano)).UTC()
	endTime := time.Unix(0, int64(sp.EndTimeUnixNano)).UTC()
	durationMS := float64(endTime.Sub(startTime)) / float64(time.Millisecond)

	s := &store.Span{
		SpanID:        hex.EncodeToString(sp.SpanId),
		ParentSpanID:  hex.EncodeToString(sp.ParentSpanId),
		TraceID:       hex.EncodeToString(sp.TraceId),
		Name:          sp.Name,
		ServiceName:   serviceName,
		StartTime:     startTime,
		DurationMS:    durationMS,
		Attributes:    attrs,
		Kind:          int(sp.Kind),
		StatusCode:    int(sp.Status.GetCode()),
		StatusMessage: sp.Status.GetMessage(),
	}

	// Blank parent if it's all zeros
	if isZeroBytes(sp.ParentSpanId) {
		s.ParentSpanID = ""
	}

	extractDBInfo(s, attrs)
	return s
}

func extractDBInfo(s *store.Span, attrs map[string]interface{}) {
	dbSystem, hasDB := attrs["db.system"].(string)
	if !hasDB {
		return
	}
	s.IsDB = true
	s.DBSystem = dbSystem

	stmt, _ := attrs["db.statement"].(string)
	s.DBStatement = stmt

	// otelpgx stores parameters as pgx.query.parameters (StringSlice)
	if params, ok := attrs["pgx.query.parameters"].([]string); ok && len(params) > 0 {
		s.DBParams = params
		if stmt != "" {
			s.DBAssembled = sqlbuilder.Assemble(stmt, params)
		}
	}
}

func attrsToMap(kvs []*commonv1.KeyValue) map[string]interface{} {
	m := make(map[string]interface{}, len(kvs))
	for _, kv := range kvs {
		m[kv.Key] = anyValueToGo(kv.Value)
	}
	return m
}

func anyValueToGo(v *commonv1.AnyValue) interface{} {
	if v == nil {
		return nil
	}
	switch vv := v.Value.(type) {
	case *commonv1.AnyValue_StringValue:
		return vv.StringValue
	case *commonv1.AnyValue_IntValue:
		return vv.IntValue
	case *commonv1.AnyValue_DoubleValue:
		return vv.DoubleValue
	case *commonv1.AnyValue_BoolValue:
		return vv.BoolValue
	case *commonv1.AnyValue_BytesValue:
		return hex.EncodeToString(vv.BytesValue)
	case *commonv1.AnyValue_ArrayValue:
		if vv.ArrayValue == nil {
			return nil
		}
		// Check if it's a string slice (for pgx.query.parameters)
		strs := make([]string, 0, len(vv.ArrayValue.Values))
		allStrings := true
		for _, av := range vv.ArrayValue.Values {
			if sv, ok := av.Value.(*commonv1.AnyValue_StringValue); ok {
				strs = append(strs, sv.StringValue)
			} else {
				allStrings = false
				break
			}
		}
		if allStrings {
			return strs
		}
		vals := make([]interface{}, len(vv.ArrayValue.Values))
		for i, av := range vv.ArrayValue.Values {
			vals[i] = anyValueToGo(av)
		}
		return vals
	case *commonv1.AnyValue_KvlistValue:
		if vv.KvlistValue == nil {
			return nil
		}
		return attrsToMap(vv.KvlistValue.Values)
	}
	return nil
}

func resourceServiceName(res interface{ GetAttributes() []*commonv1.KeyValue }) string {
	if res == nil {
		return "unknown"
	}
	for _, kv := range res.GetAttributes() {
		if kv.Key == "service.name" {
			if sv, ok := kv.Value.Value.(*commonv1.AnyValue_StringValue); ok {
				return sv.StringValue
			}
		}
	}
	return "unknown"
}

func isZeroBytes(b []byte) bool {
	for _, v := range b {
		if v != 0 {
			return false
		}
	}
	return true
}

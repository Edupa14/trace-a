package sqlbuilder

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

// Assemble replaces $1, $2, ... placeholders in statement with their formatted SQL literals.
// params come from otelpgx's pgx.query.parameters attribute (fmt.Sprintf("%+v", arg) per element).
func Assemble(statement string, params []string) string {
	if len(params) == 0 || statement == "" {
		return statement
	}
	result := statement
	for i := len(params); i >= 1; i-- {
		result = strings.ReplaceAll(result, fmt.Sprintf("$%d", i), formatParam(params[i-1]))
	}
	return result
}

// formatParam converts an otelpgx parameter string (fmt.Sprintf("%+v", arg)) into a SQL literal.
//
// Key rule: only treat a value as numeric if its canonical string representation
// matches the raw input exactly. This prevents false positives like "0003" being
// treated as the integer 3 — strconv parses it fine but Sprint(3)="3" ≠ "0003",
// so it should be quoted as a string literal '0003'.
func formatParam(raw string) string {
	if raw == "<nil>" || strings.EqualFold(raw, "null") {
		return "NULL"
	}
	if raw == "true" || raw == "false" {
		return raw
	}

	// Integer: only if canonical (e.g. "42"→42→"42" ✓, "0003"→3→"3" ✗)
	if v, err := strconv.ParseInt(raw, 10, 64); err == nil {
		if strconv.FormatInt(v, 10) == raw {
			return raw
		}
	}

	// Float: only if canonical (e.g. "3.14"→3.14→"3.14" ✓, "3.10"→3.1→"3.1" ✗)
	if v, err := strconv.ParseFloat(raw, 64); err == nil {
		if strconv.FormatFloat(v, 'f', -1, 64) == raw {
			return raw
		}
	}

	// Go slice → PostgreSQL array literal
	if strings.HasPrefix(raw, "[") && strings.HasSuffix(raw, "]") {
		return goSliceToPostgresArray(raw)
	}

	// Go time value
	if t, err := parseGoTime(raw); err == nil {
		return "'" + t.UTC().Format("2006-01-02T15:04:05.999999999Z") + "'"
	}

	return "'" + strings.ReplaceAll(raw, "'", "''") + "'"
}

func goSliceToPostgresArray(raw string) string {
	inner := strings.TrimSpace(raw[1 : len(raw)-1])
	if inner == "" {
		return "'{}'"
	}
	parts := strings.Fields(inner)
	elems := make([]string, len(parts))
	for i, p := range parts {
		if v, err := strconv.ParseInt(p, 10, 64); err == nil && strconv.FormatInt(v, 10) == p {
			elems[i] = p
		} else if v, err := strconv.ParseFloat(p, 64); err == nil && strconv.FormatFloat(v, 'f', -1, 64) == p {
			elems[i] = p
		} else if p == "true" || p == "false" {
			elems[i] = p
		} else if p == "<nil>" {
			elems[i] = "NULL"
		} else {
			elems[i] = `"` + strings.ReplaceAll(p, `"`, `\"`) + `"`
		}
	}
	return "'{" + strings.Join(elems, ",") + "}'"
}

func parseGoTime(s string) (time.Time, error) {
	formats := []string{
		"2006-01-02 15:04:05.999999999 -0700 MST",
		"2006-01-02 15:04:05 -0700 MST",
		"2006-01-02T15:04:05Z07:00",
		"2006-01-02T15:04:05.999999999Z07:00",
	}
	for _, f := range formats {
		if t, err := time.Parse(f, strings.TrimSpace(s)); err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("not a time")
}

export function fmtDuration(ms: number | null | undefined): string {
  if (ms == null) return '—'
  if (ms < 1) return `${(ms * 1000).toFixed(0)}µs`
  if (ms < 1000) return `${ms.toFixed(2)}ms`
  return `${(ms / 1000).toFixed(3)}s`
}

export function fmtTime(ts: string | null | undefined): string {
  if (!ts) return ''
  const d = new Date(ts)
  return d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
    '.' + String(d.getMilliseconds()).padStart(3, '0')
}

export function fmtAttr(v: unknown): string {
  if (v == null) return 'null'
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

export function prettyJSON(s: string): string {
  try { return JSON.stringify(JSON.parse(s), null, 2) }
  catch { return s }
}

export function durationColor(ms: number): string {
  if (ms > 1000) return 'text-red-400'
  if (ms > 200) return 'text-amber-400'
  return 'text-emerald-400'
}

import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import type { Trace } from '../../lib/types'
import { SpanRow } from '../traces/SpanRow'
import { durationColor, fmtDuration, fmtTime } from '../../lib/fmt'

export function TracePreview({ traceId }: { traceId: string }) {
  const [trace, setTrace] = useState<Trace | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.traces.get(traceId)
      .then(setTrace)
      .catch(() => setTrace(null))
      .finally(() => setLoading(false))
  }, [traceId])

  if (loading) {
    return (
      <div className="text-xs text-slate-600 py-3 px-4 animate-pulse">Cargando traza…</div>
    )
  }

  if (!trace) {
    return (
      <div className="text-xs text-slate-600 py-3 px-4">Traza no encontrada</div>
    )
  }

  const sorted = [...trace.spans].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  )

  return (
    <div className="border-t border-slate-800 bg-slate-950/60">
      {/* Trace header */}
      <div className="flex items-center gap-5 px-4 py-2 border-b border-slate-800/60 text-xs">
        <span className="text-indigo-400 font-medium">{trace.service_name}</span>
        <span className="text-slate-500">
          Duración{' '}
          <span className={`font-mono ${durationColor(trace.duration_ms)}`}>
            {fmtDuration(trace.duration_ms)}
          </span>
        </span>
        <span className="text-slate-500">
          {trace.span_count} spans
          {trace.db_span_count > 0 && (
            <span className="ml-2 px-1 rounded bg-emerald-900/40 text-emerald-400">
              {trace.db_span_count} SQL
            </span>
          )}
        </span>
        <span className="text-slate-600 font-mono text-xs ml-auto">{fmtTime(trace.start_time)}</span>
      </div>

      {/* Column headers */}
      <div className="flex text-xs text-slate-700 font-medium uppercase tracking-wider border-b border-slate-800/60 bg-slate-900/40">
        <div className="w-1/2 px-4 py-1">Span</div>
        <div className="w-1/2 px-3 py-1 flex justify-between">
          <span>0</span>
          <span>{fmtDuration(trace.duration_ms)}</span>
        </div>
      </div>

      {/* Spans */}
      <div className="max-h-80 overflow-y-auto">
        {sorted.map(span => (
          <SpanRow key={span.span_id} span={span} trace={trace} />
        ))}
      </div>
    </div>
  )
}

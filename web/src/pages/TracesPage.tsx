import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTraces } from '../hooks/useTraces'
import { SpanRow } from '../components/traces/SpanRow'
import { durationColor, fmtDuration, fmtTime } from '../lib/fmt'
import type { TraceSummary } from '../lib/types'

function TraceItem({ tr, selected, onClick, itemRef }: { tr: TraceSummary; selected: boolean; onClick: () => void; itemRef?: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      ref={itemRef}
      onClick={onClick}
      className={`px-3 py-2 cursor-pointer transition-colors border-l-2 ${selected ? 'bg-indigo-950/60 border-indigo-500' : 'border-transparent hover:bg-slate-800/40'}`}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-indigo-400 truncate">{tr.service_name}</div>
          <div className="text-xs text-slate-200 truncate font-medium mt-0.5">{tr.root_op || '—'}</div>
        </div>
        <span className={`font-mono text-xs shrink-0 mt-0.5 ${durationColor(tr.duration_ms)}`}>
          {fmtDuration(tr.duration_ms)}
        </span>
      </div>
      <div className="flex items-center gap-2 mt-0.5">
        <span className="text-xs text-slate-600">{fmtTime(tr.start_time)}</span>
        <span className="text-xs text-slate-700">{tr.span_count} spans</span>
        {tr.db_span_count > 0 && (
          <span className="text-xs px-1 rounded bg-emerald-900/40 text-emerald-400">{tr.db_span_count} SQL</span>
        )}
      </div>
    </div>
  )
}

export function TracesPage() {
  const location = useLocation()
  const active = location.pathname.startsWith('/traces') || location.pathname === '/'
  const { traces, selected, selectTrace, clearTraces } = useTraces(active)
  const [filter, setFilter] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const selectedItemRef = useRef<HTMLDivElement>(null)

  // Auto-select trace from ?select=<id> query param (coming from history)
  const selectParam = new URLSearchParams(location.search).get('select')
  const handledSelect = useRef<string | null>(null)
  useEffect(() => {
    if (!selectParam || handledSelect.current === selectParam) return
    if (traces.find(t => t.trace_id === selectParam)) {
      handledSelect.current = selectParam
      selectTrace(selectParam)
    }
  }, [selectParam, traces, selectTrace])

  // Scroll selected item into view
  useEffect(() => {
    selectedItemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected?.trace_id])

  const filtered = filter
    ? traces.filter(t => t.service_name?.toLowerCase().includes(filter.toLowerCase()) || t.root_op?.toLowerCase().includes(filter.toLowerCase()))
    : traces

  const sorted = [...(selected?.spans ?? [])].sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 shrink-0 border-r border-slate-800 flex flex-col bg-slate-900/30">
        <div className="flex items-center gap-2 px-3 py-1.5 border-b border-slate-800">
          <input
            type="text" value={filter} onChange={e => setFilter(e.target.value)}
            placeholder="Filtrar..."
            className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <label className="flex items-center gap-1 text-xs text-slate-500 cursor-pointer select-none shrink-0">
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} className="accent-indigo-500" /> live
          </label>
          <button onClick={clearTraces} className="text-slate-600 hover:text-red-400 transition-colors text-xs">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center h-40 text-slate-700 text-xs">Esperando trazas en :4317</div>
          ) : (
            filtered.map(tr => (
              <TraceItem
                key={tr.trace_id} tr={tr}
                selected={selected?.trace_id === tr.trace_id}
                onClick={() => selectTrace(tr.trace_id)}
                itemRef={selected?.trace_id === tr.trace_id ? selectedItemRef : undefined}
              />
            ))
          )}
        </div>
      </aside>

      {/* Detail */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-slate-700 text-xs">Selecciona una traza</div>
        ) : (
          <>
            {/* Info bar */}
            <div className="flex items-center gap-6 px-4 py-1.5 bg-slate-900 border-b border-slate-800 shrink-0 text-xs">
              <span className="text-slate-500">Servicio <span className="text-indigo-300">{selected.service_name}</span></span>
              <span className="text-slate-500">Duración <span className={`font-mono ${durationColor(selected.duration_ms)}`}>{fmtDuration(selected.duration_ms)}</span></span>
              <span className="text-slate-500">Spans <span className="text-slate-300">{selected.span_count}</span></span>
              <span className="font-mono text-slate-700 select-all ml-2">{selected.trace_id}</span>
            </div>
            {/* Column headers */}
            <div className="flex shrink-0 border-b border-slate-800 bg-slate-900/50 text-xs text-slate-600 font-medium uppercase tracking-wider">
              <div className="w-1/2 px-4 py-1">Span</div>
              <div className="w-1/2 px-3 py-1 flex justify-between">
                <span>0</span><span>{fmtDuration(selected.duration_ms)}</span>
              </div>
            </div>
            {/* Spans */}
            <div className="flex-1 overflow-y-auto">
              {sorted.map(span => <SpanRow key={span.span_id} span={span} trace={selected} />)}
            </div>
          </>
        )}
      </main>
    </div>
  )
}

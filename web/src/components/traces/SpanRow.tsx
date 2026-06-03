import { useState } from 'react'
import type { Span, Trace } from '../../lib/types'
import { fmtAttr, fmtDuration } from '../../lib/fmt'
import { CopyButton } from '../ui/CopyButton'

const KIND_LABEL: Record<number, string> = { 0: 'SPAN', 1: 'INTERNAL', 2: 'SERVER', 3: 'CLIENT', 4: 'PRODUCER', 5: 'CONSUMER' }

function barStyle(span: Span, trace: Trace): React.CSSProperties {
  if (!trace.duration_ms) return { left: '0%', width: '100%' }
  const trStart = new Date(trace.start_time).getTime()
  const spStart = new Date(span.start_time).getTime()
  const left = Math.max(0, ((spStart - trStart) / trace.duration_ms) * 100)
  const width = Math.max(0.3, (span.duration_ms / trace.duration_ms) * 100)
  return { left: `${Math.min(left, 99)}%`, width: `${Math.min(width, 100 - Math.min(left, 99))}%` }
}

function depth(span: Span, spans: Span[]): number {
  const map = new Map(spans.map(s => [s.span_id, s.parent_span_id]))
  let d = 0, cur = span.parent_span_id
  while (cur && d < 20) { d++; cur = map.get(cur) ?? '' }
  return d
}

export function SpanRow({ span, trace }: { span: Span; trace: Trace }) {
  const [open, setOpen] = useState(false)
  const [rawOpen, setRawOpen] = useState(false)
  const d = depth(span, trace.spans)
  const barColor = span.is_db ? 'bg-emerald-500' : span.status_code === 2 ? 'bg-red-500' : span.kind === 2 ? 'bg-indigo-500' : span.kind === 3 ? 'bg-sky-500' : 'bg-slate-500'
  const kindClass = span.is_db ? 'bg-emerald-900/60 text-emerald-300' : span.kind === 2 ? 'bg-indigo-900/50 text-indigo-300' : span.kind === 3 ? 'bg-sky-900/50 text-sky-300' : 'bg-slate-800 text-slate-500'

  return (
    <div>
      {/* Row */}
      <div
        onClick={() => setOpen(o => !o)}
        className={`flex items-stretch border-b border-slate-800/50 cursor-pointer hover:bg-slate-800/25 transition-colors ${open ? 'bg-slate-800/20' : ''}`}
      >
        {/* Name column */}
        <div className="w-1/2 flex items-center gap-1.5 py-1.5 pr-2 min-w-0" style={{ paddingLeft: d * 14 + 12 }}>
          <span className="text-slate-600 w-3 text-center shrink-0 text-xs">{open ? '▼' : '▶'}</span>
          <span className={`shrink-0 text-xs px-1 rounded font-mono ${kindClass}`}>
            {span.is_db ? 'db' : KIND_LABEL[span.kind] ?? 'SPAN'}
          </span>
          {span.status_code === 2 && <span className="text-red-400 text-xs shrink-0">✕</span>}
          <span className="truncate text-xs text-slate-200">{span.name}</span>
        </div>
        {/* Timeline column */}
        <div className="w-1/2 relative flex items-center py-1.5 pl-3 pr-4">
          {[25, 50, 75].map(p => (
            <div key={p} className="absolute top-0 bottom-0 w-px bg-slate-800/80" style={{ left: `${p}%` }} />
          ))}
          <div className={`absolute top-1/2 -translate-y-1/2 h-2.5 rounded-sm min-w-[2px] ${barColor}`} style={barStyle(span, trace)} />
          <span className="absolute right-2 text-xs font-mono text-slate-500 pointer-events-none">
            {fmtDuration(span.duration_ms)}
          </span>
        </div>
      </div>

      {/* Detail panel */}
      {open && (
        <div className="border-b border-slate-800 bg-slate-900/60" style={{ paddingLeft: d * 14 + 28 }}>
          <div className="pr-6 py-3 space-y-4">
            {span.is_db && (
              <div className="space-y-3">
                {/* Assembled SQL */}
                {span.db_assembled && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Query armada</span>
                      <CopyButton text={span.db_assembled} />
                    </div>
                    <pre className="text-xs font-mono text-emerald-100 bg-slate-950 border border-emerald-900/50 rounded p-3 leading-relaxed whitespace-pre-wrap break-words">
                      {span.db_assembled}
                    </pre>
                  </div>
                )}
                {/* Params */}
                {span.db_params && span.db_params.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Parámetros</div>
                    <div className="flex flex-wrap gap-1.5">
                      {span.db_params.map((p, i) => (
                        <span key={i} className="inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                          <span className="text-slate-500">${i + 1}</span>
                          <span className="text-amber-300">{p}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {/* Raw SQL collapsible */}
                {span.db_statement && (
                  <div>
                    <button onClick={e => { e.stopPropagation(); setRawOpen(o => !o) }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-400 uppercase tracking-wider mb-1 transition-colors">
                      <span className="text-slate-600">{rawOpen ? '▼' : '▶'}</span> SQL original
                    </button>
                    {rawOpen && (
                      <div>
                        <div className="flex justify-end mb-1">
                          <CopyButton text={span.db_statement} />
                        </div>
                        <pre className="text-xs font-mono text-slate-400 bg-slate-950 border border-slate-800 rounded p-3 leading-relaxed whitespace-pre-wrap break-words">
                          {span.db_statement}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
                {span.db_statement && !span.db_params?.length && (
                  <p className="text-xs text-slate-600 italic">
                    Sin parámetros — activa <code className="text-slate-500">WithIncludeQueryParameters()</code> en otelpgx
                  </p>
                )}
                {span.status_code === 2 && span.status_message && (
                  <pre className="text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded p-2 font-mono whitespace-pre-wrap">
                    {span.status_message}
                  </pre>
                )}
              </div>
            )}

            {/* Attributes */}
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Atributos</div>
              <table className="w-full text-xs font-mono border-collapse">
                <tbody>
                  {Object.entries(span.attributes ?? {}).map(([k, v]) => (
                    <tr key={k} className="hover:bg-slate-800/30">
                      <td className="py-0.5 pr-4 text-slate-500 whitespace-nowrap align-top w-px">{k}</td>
                      <td className="py-0.5 text-slate-300 break-all">{fmtAttr(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

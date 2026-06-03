import { useEffect, useRef, useState } from 'react'
import { useLogs } from '../../hooks/useProjects'

interface Props {
  projectName: string | null
  isRunning: boolean
}

export function LogsPanel({ projectName, isRunning }: Props) {
  const { logs, clear } = useLogs(projectName, isRunning)
  const [autoScroll, setAutoScroll] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (autoScroll) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs, autoScroll])

  if (!projectName) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-600">
        <svg className="w-8 h-8 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span className="text-sm">Selecciona un proyecto para ver sus logs</span>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          {isRunning ? (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-slate-600 shrink-0" />
          )}
          <span className="text-xs text-slate-400 font-mono">{projectName}</span>
          {isRunning ? (
            <span className="text-xs text-emerald-600">en vivo</span>
          ) : logs.length > 0 ? (
            <span className="text-xs text-slate-600">última ejecución · {logs.length} líneas</span>
          ) : (
            <span className="text-xs text-slate-700">sin logs — inicia el proyecto para ver output</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer select-none">
            <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} className="accent-indigo-500" />
            auto-scroll
          </label>
          {logs.length > 0 && (
            <button onClick={clear} className="text-xs text-slate-600 hover:text-red-400 transition-colors">
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Log output */}
      <div className="flex-1 overflow-y-auto bg-slate-950">
        {logs.length === 0 && isRunning && (
          <div className="flex items-center justify-center h-24 text-slate-700 text-xs animate-pulse">
            Esperando output…
          </div>
        )}
        {logs.map((line, i) => (
          <div key={i} className={`log-line ${
            line.is_error ? 'text-red-400' : /warn/i.test(line.text) ? 'text-amber-400' : 'text-slate-400'
          }`}>
            <span className="text-slate-700 mr-2 select-none">
              {new Date(line.time).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}

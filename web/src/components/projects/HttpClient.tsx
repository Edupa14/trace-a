import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useHttpClient, type HttpRequest } from '../../hooks/useHttpClient'
import { parseCurl, toCurl } from '../../lib/curl'
import { fmtDuration, fmtTime, prettyJSON } from '../../lib/fmt'
import { CopyButton } from '../ui/CopyButton'
import type { HistoryEntry, SavedRequest } from '../../lib/types'

const EMPTY_REQ: HttpRequest = { method: 'GET', url: '', headers: [], body: '', name: '' }

const methodColor = (m: string) =>
  m === 'GET' ? 'text-sky-400' : m === 'DELETE' ? 'text-red-400' : 'text-amber-400'

// ── History item with detail panel ───────────────────────────────────────────
function HistoryItem({ h, onLoad }: { h: HistoryEntry; onLoad: () => void }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const hasBody = !!(h.body && h.body.trim().length > 0)
  const headers = Object.entries(h.headers ?? {}).filter(([k]) => k.toLowerCase() !== 'traceparent')

  return (
    <div className="border-b border-slate-800/50">
      {/* Summary row */}
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-slate-800/30 transition-colors">

        {/* Detail toggle */}
        <button
          onClick={() => setOpen(o => !o)}
          className={`shrink-0 p-1 rounded transition-colors ${open ? 'text-indigo-400 bg-indigo-900/30' : 'text-slate-600 hover:text-slate-400 hover:bg-slate-800'}`}
          title="Ver detalle"
        >
          <svg className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>

        {/* Clickable summary → load into builder */}
        <div onClick={onLoad} className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
          <span className={`text-xs font-mono font-semibold w-14 shrink-0 ${methodColor(h.method)}`}>{h.method}</span>
          <span className="text-xs font-mono text-slate-300 truncate flex-1">{h.url}</span>
          <span className={`text-xs font-mono font-bold shrink-0 ${h.status >= 400 ? 'text-red-400' : 'text-emerald-400'}`}>{h.status}</span>
          <span className="text-xs font-mono text-slate-600 shrink-0">{fmtDuration(h.duration_ms)}</span>
          <span className="text-xs text-slate-700 shrink-0 hidden sm:block">{fmtTime(h.sent_at)}</span>
        </div>

        {/* Copy as cURL */}
        <CopyButton
          text={toCurl(h.method, h.url, h.headers ?? {}, h.body ?? '')}
          className="shrink-0 text-xs"
          label="cURL"
        />

        {/* Trace button */}
        {h.trace_id ? (
          <button
            onClick={() => navigate(`/traces?select=${h.trace_id}`)}
            className="flex items-center gap-1 text-xs px-2 py-1 rounded border shrink-0 transition-colors bg-slate-800 border-slate-600 text-slate-400 hover:border-indigo-600 hover:text-indigo-300"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Traza
          </button>
        ) : (
          <span className="text-xs px-2 py-1 rounded border border-slate-800 text-slate-700 shrink-0">Sin traza</span>
        )}
      </div>

      {/* Detail panel */}
      {open && (
        <div className="mx-3 mb-3 rounded-lg border border-slate-800 overflow-hidden text-xs">
          {/* Tabs */}
          <RequestDetailTabs h={h} headers={headers} hasBody={hasBody} />
        </div>
      )}
    </div>
  )
}

function RequestDetailTabs({ h, headers, hasBody }: {
  h: HistoryEntry
  headers: [string, string][]
  hasBody: boolean
}) {
  const [tab, setTab] = useState<'response' | 'request' | 'headers'>('response')

  return (
    <>
      {/* Tab bar */}
      <div className="flex border-b border-slate-800 bg-slate-900/80">
        {(['response', 'request', 'headers'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-medium transition-colors capitalize ${tab === t ? 'text-slate-200 border-b border-indigo-500' : 'text-slate-600 hover:text-slate-400'}`}>
            {t === 'response' ? 'Respuesta' : t === 'request' ? 'Body enviado' : 'Headers'}
            {t === 'headers' && headers.length > 0 && <span className="ml-1 text-slate-700">({headers.length})</span>}
          </button>
        ))}
        <div className="ml-auto flex items-center pr-2 gap-2">
          <span className={`font-mono font-bold ${h.status >= 400 ? 'text-red-400' : 'text-emerald-400'}`}>{h.status}</span>
          <span className="text-slate-600">{fmtDuration(h.duration_ms)}</span>
          {tab === 'response' && h.response && <CopyButton text={h.response} />}
          {tab === 'request' && h.body && <CopyButton text={h.body} />}
        </div>
      </div>

      {/* Response body */}
      {tab === 'response' && (
        <pre className="p-3 text-xs font-mono text-slate-300 bg-slate-950 max-h-72 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed">
          {h.response ? prettyJSON(h.response) : <span className="text-slate-700 italic">Sin respuesta</span>}
        </pre>
      )}

      {/* Request body */}
      {tab === 'request' && (
        <pre className="p-3 text-xs font-mono text-slate-300 bg-slate-950 max-h-72 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed">
          {hasBody ? prettyJSON(h.body) : <span className="text-slate-700 italic">Sin body</span>}
        </pre>
      )}

      {/* Headers */}
      {tab === 'headers' && (
        <div className="bg-slate-950 max-h-72 overflow-y-auto">
          {headers.length === 0 ? (
            <p className="p-3 text-slate-700 italic">Sin headers</p>
          ) : (
            <table className="w-full text-xs font-mono">
              <tbody>
                {headers.map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-800/40 hover:bg-slate-800/20">
                    <td className="px-3 py-1.5 text-amber-300 whitespace-nowrap align-top w-2/5">{k}</td>
                    <td className="px-3 py-1.5 text-slate-400 break-all">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  )
}

// Helpers to persist Builder form state across tab navigation
const SS_REQ        = 'trace-a:http-form-req'
const SS_CURL_INPUT = 'trace-a:http-curl-input'
const SS_CURL_ERROR = 'trace-a:http-curl-error'

function ssGetForm<T>(key: string, fallback: T): T {
  try { const v = sessionStorage.getItem(key); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
function ssSetForm(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch {}
}

// ── Builder ───────────────────────────────────────────────────────────────────
function Builder() {
  const { saved, history, sending, sendError, lastResponse, lastTraceId, traceLinking, send, saveRequest, deleteSaved } = useHttpClient()
  const navigate = useNavigate()
  const [req, setReqState] = useState<HttpRequest>(() => ssGetForm(SS_REQ, EMPTY_REQ))
  const [curlInput, setCurlInputState] = useState(() => ssGetForm(SS_CURL_INPUT, ''))
  const [curlError, setCurlErrorState] = useState(() => ssGetForm(SS_CURL_ERROR, ''))
  const [curlOpen, setCurlOpen] = useState(() => !!ssGetForm(SS_CURL_INPUT, ''))
  const [headersOpen, setHeadersOpen] = useState(true)
  const [bodyOpen, setBodyOpen] = useState(true)

  // Wrap setters to also persist
  const setReq = (v: HttpRequest | ((p: HttpRequest) => HttpRequest)) => {
    setReqState(prev => {
      const next = typeof v === 'function' ? v(prev) : v
      ssSetForm(SS_REQ, next)
      return next
    })
  }
  const setCurlInput = (v: string) => { setCurlInputState(v); ssSetForm(SS_CURL_INPUT, v) }
  const setCurlError = (v: string) => { setCurlErrorState(v); ssSetForm(SS_CURL_ERROR, v) }

  const loadIntoForm = (r: { method: string; url: string; headers: Record<string, string>; body: string; name?: string }) => {
    setReq({
      method: r.method,
      url: r.url,
      // Drop traceparent — a fresh one is injected automatically on send
      headers: Object.entries(r.headers ?? {})
        .filter(([k]) => k.toLowerCase() !== 'traceparent')
        .map(([key, value]) => ({ key, value })),
      body: r.body || '',
      name: (r as SavedRequest).name || '',
    })
    navigate('/projects/http')
  }

  // Pick up a request loaded from the history page
  useEffect(() => {
    const raw = sessionStorage.getItem('trace-a:load-req')
    if (!raw) return
    sessionStorage.removeItem('trace-a:load-req')
    try { loadIntoForm(JSON.parse(raw)) } catch { /* ignore */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const doParseCurl = () => {
    const result = parseCurl(curlInput)
    if (typeof result === 'string') { setCurlError(result); return }
    setCurlError('')
    loadIntoForm({ ...result, headers: result.headers })
    setCurlInput('')
    setCurlOpen(false)
    try { sessionStorage.removeItem(SS_CURL_INPUT); sessionStorage.removeItem(SS_CURL_ERROR) } catch {}
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {/* cURL importer */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <button onClick={() => setCurlOpen(o => !o)}
          className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors">
          <span className="text-slate-600 text-xs">{curlOpen ? '▼' : '▶'}</span>
          <span className="font-mono text-slate-500">$</span> Importar cURL
        </button>
        {curlOpen && (
          <div className="px-4 pb-4 space-y-2 border-t border-slate-800">
            <textarea
              value={curlInput}
              onChange={e => setCurlInput(e.target.value)}
              onPaste={() => setTimeout(() => { if (curlInput.trim()) doParseCurl() }, 50)}
              rows={6} placeholder="Pega aquí el comando curl..."
              className="w-full mt-2 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-y"
            />
            {curlError && (
              <div className="text-xs text-red-400 bg-red-950/30 border border-red-900/40 rounded px-3 py-2 font-mono">
                {curlError}
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={doParseCurl}
                className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors">
                Parsear
              </button>
              <button onClick={() => { setCurlInput(''); setCurlError(''); setCurlOpen(false); try { sessionStorage.removeItem(SS_CURL_INPUT); sessionStorage.removeItem(SS_CURL_ERROR) } catch {} }}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-400 transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Request form */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex gap-2">
          <select value={req.method} onChange={e => setReq(r => ({ ...r, method: e.target.value }))}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-slate-200 focus:outline-none w-24 shrink-0">
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(m => <option key={m}>{m}</option>)}
          </select>
          <input type="text" value={req.url} onChange={e => setReq(r => ({ ...r, url: e.target.value }))}
            placeholder="http://localhost:8080/api/v1/..."
            className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <CopyButton
            text={toCurl(req.method, req.url,
              Object.fromEntries(req.headers.filter(h => h.key).map(h => [h.key, h.value])),
              req.body)}
            label="cURL"
            className="shrink-0"
          />
          <button onClick={() => send(req)} disabled={sending}
            className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-medium text-white transition-colors">
            {sending ? 'Enviando…' : 'Enviar'}
          </button>
        </div>

        <div className="flex gap-2">
          <input type="text" value={req.name} onChange={e => setReq(r => ({ ...r, name: e.target.value }))}
            placeholder="Nombre para guardar (opcional)"
            className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-300 placeholder-slate-600 focus:outline-none"
          />
          <button onClick={() => saveRequest(req)}
            className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 border border-slate-600 text-xs text-slate-300 transition-colors">
            Guardar
          </button>
        </div>

        {/* Headers */}
        <div>
          <button onClick={() => setHeadersOpen(o => !o)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-400 uppercase tracking-wider mb-2">
            <span className="text-slate-600">{headersOpen ? '▼' : '▶'}</span> Headers
          </button>
          {headersOpen && (
            <div className="space-y-1.5">
              {req.headers.map((h, i) => (
                <div key={i} className="flex gap-1.5">
                  <input type="text" value={h.key}
                    onChange={e => setReq(r => ({ ...r, headers: r.headers.map((hh, ii) => ii === i ? { ...hh, key: e.target.value } : hh) }))}
                    placeholder="Header"
                    className="w-1/3 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none" />
                  <input type="text" value={h.value}
                    onChange={e => setReq(r => ({ ...r, headers: r.headers.map((hh, ii) => ii === i ? { ...hh, value: e.target.value } : hh) }))}
                    placeholder="Valor"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none" />
                  <button onClick={() => setReq(r => ({ ...r, headers: r.headers.filter((_, ii) => ii !== i) }))}
                    className="text-slate-600 hover:text-red-400 text-xs px-1">✕</button>
                </div>
              ))}
              <button onClick={() => setReq(r => ({ ...r, headers: [...r.headers, { key: '', value: '' }] }))}
                className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
                + Agregar header
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        {['POST', 'PUT', 'PATCH'].includes(req.method) && (
          <div>
            <button onClick={() => setBodyOpen(o => !o)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-400 uppercase tracking-wider mb-2">
              <span className="text-slate-600">{bodyOpen ? '▼' : '▶'}</span> Body (JSON)
            </button>
            {bodyOpen && (
              <textarea value={req.body} onChange={e => setReq(r => ({ ...r, body: e.target.value }))}
                rows={6} placeholder={'{"key": "value"}'}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
              />
            )}
          </div>
        )}
      </div>

      {/* Send error */}
      {sendError && (
        <div className="bg-red-950/40 border border-red-800/60 rounded-lg p-3 space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-red-400 uppercase tracking-wider">Error al enviar</span>
          </div>
          <p className="text-xs font-mono text-red-300 break-all">{sendError}</p>
          <p className="text-xs text-red-700">
            Verifica que el servicio esté corriendo y la URL sea correcta.
          </p>
        </div>
      )}

      {/* Last response */}
      {lastResponse && (
        <div className={`bg-slate-900 border rounded-lg p-4 space-y-2 ${lastResponse.status >= 400 ? 'border-red-800/50' : 'border-emerald-800/50'}`}>
          <div className="flex items-center gap-4 text-xs">
            <span className={`font-mono font-bold ${lastResponse.status >= 400 ? 'text-red-400' : 'text-emerald-400'}`}>
              {lastResponse.status}
            </span>
            <span className="text-slate-500">{fmtDuration(lastResponse.duration_ms)}</span>
            <span className="text-slate-500">{fmtTime(lastResponse.sent_at)}</span>
            <div className="ml-auto flex items-center gap-2">
              {traceLinking && (
                <span className="flex items-center gap-1.5 text-xs text-slate-500 animate-pulse">
                  <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3V4a10 10 0 100 20 10 10 0 010-20"/>
                  </svg>
                  Buscando traza…
                </span>
              )}
              {lastTraceId && !traceLinking && (
                <button
                  onClick={() => navigate(`/traces?select=${lastTraceId}`)}
                  className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border bg-indigo-900/40 border-indigo-600/60 text-indigo-300 hover:bg-indigo-800/60 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Ver traza
                </button>
              )}
              <CopyButton
                text={toCurl(lastResponse.method, lastResponse.url, lastResponse.headers ?? {}, lastResponse.body ?? '')}
                label="cURL"
              />
              <CopyButton text={lastResponse.response} />
            </div>
          </div>
          <pre className="text-xs font-mono text-slate-300 bg-slate-950 border border-slate-800 rounded p-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words">
            {prettyJSON(lastResponse.response)}
          </pre>
        </div>
      )}

      {/* Saved requests */}
      {saved.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Guardados</div>
          <div className="space-y-1">
            {saved.map(r => (
              <div key={r.id}
                onClick={() => loadIntoForm(r)}
                className="flex items-center gap-2 px-3 py-2 rounded bg-slate-900 border border-slate-800 hover:border-slate-600 hover:bg-slate-800/50 cursor-pointer transition-colors">
                <span className={`text-xs font-mono font-semibold w-16 shrink-0 ${methodColor(r.method)}`}>{r.method}</span>
                <span className="text-xs text-slate-400 truncate flex-1">{r.name || r.url}</span>
                <button
                  onClick={e => { e.stopPropagation(); deleteSaved(r.id) }}
                  className="text-xs text-slate-600 hover:text-red-400 shrink-0 transition-colors">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History preview — last 3 entries with trace links */}
      {history.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Recientes</div>
            <button onClick={() => navigate('/projects/history')}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
              Ver todo →
            </button>
          </div>
          <div className="rounded-lg border border-slate-800 overflow-hidden">
            {history.slice(0, 5).map(h => (
              <HistoryItem key={h.id} h={h} onLoad={() => loadIntoForm(h)} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── History list ──────────────────────────────────────────────────────────────
function HistoryList() {
  const { history } = useHttpClient()
  const navigate = useNavigate()

  const loadIntoForm = (h: HistoryEntry) => {
    // Store in sessionStorage so Builder can pick it up, then navigate
    sessionStorage.setItem('trace-a:load-req', JSON.stringify(h))
    navigate('/projects/http')
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {history.length === 0 && (
        <div className="flex items-center justify-center h-40 text-slate-700 text-xs">
          Sin peticiones enviadas aún
        </div>
      )}
      {history.map(h => (
        <HistoryItem key={h.id} h={h} onLoad={() => loadIntoForm(h)} />
      ))}
    </div>
  )
}

// ── Entry point — controlled by route ─────────────────────────────────────────
export function HttpClient() {
  const location = useLocation()
  return location.pathname === '/projects/history' ? <HistoryList /> : <Builder />
}

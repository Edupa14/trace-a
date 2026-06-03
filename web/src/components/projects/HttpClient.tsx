import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useHttpClient } from '../../hooks/useHttpClient'
import { useCollections } from '../../hooks/useCollections'
import { useTabs } from '../../contexts/TabsContext'
import { useEnv } from '../../contexts/EnvContext'
import { parseCurl, toCurl } from '../../lib/curl'
import { fmtDuration, fmtTime } from '../../lib/fmt'
import { CopyButton } from '../ui/CopyButton'
import { JsonViewer } from '../ui/JsonViewer'
import type { HistoryEntry, SavedRequest } from '../../lib/types'

// ── Helpers ───────────────────────────────────────────────────────────────────
const SS_ERROR    = 'trace-a:send-error'
const SS_RESPONSE = 'trace-a:last-response'
const SS_TRACE    = 'trace-a:last-trace-id'

function ssGet<T>(key: string): T | null {
  try { const v = sessionStorage.getItem(key); return v ? JSON.parse(v) : null } catch { return null }
}
function ssSet(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch {}
}
function ssDel(key: string) {
  try { sessionStorage.removeItem(key) } catch {}
}

const METHOD_COLOR = (m: string) =>
  m === 'GET' ? 'text-sky-400' : m === 'DELETE' ? 'text-red-400' :
  m === 'PUT' ? 'text-indigo-400' : m === 'PATCH' ? 'text-purple-400' : 'text-amber-400'

// ── History item ──────────────────────────────────────────────────────────────
function HistoryItem({ h, onLoad }: { h: HistoryEntry; onLoad: () => void }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const hasBody = !!(h.body?.trim())
  const headers = Object.entries(h.headers ?? {}).filter(([k]) => k.toLowerCase() !== 'traceparent')

  return (
    <div className="border-b border-slate-800/50">
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-slate-800/30 transition-colors">
        <button onClick={() => setOpen(o => !o)}
          className={`shrink-0 p-1 rounded transition-colors ${open ? 'text-indigo-400 bg-indigo-900/30' : 'text-slate-600 hover:text-slate-400 hover:bg-slate-800'}`}>
          <svg className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
          </svg>
        </button>
        <div onClick={onLoad} className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
          <span className={`text-xs font-mono font-semibold w-14 shrink-0 ${METHOD_COLOR(h.method)}`}>{h.method}</span>
          <span className="text-xs font-mono text-slate-300 truncate flex-1">{h.url}</span>
          <span className={`text-xs font-mono font-bold shrink-0 ${h.status >= 400 ? 'text-red-400' : 'text-emerald-400'}`}>{h.status}</span>
          <span className="text-xs font-mono text-slate-600 shrink-0">{fmtDuration(h.duration_ms)}</span>
          <span className="text-xs text-slate-700 shrink-0 hidden sm:block">{fmtTime(h.sent_at)}</span>
        </div>
        <CopyButton text={toCurl(h.method, h.url, h.headers ?? {}, h.body ?? '')} label="cURL" className="shrink-0 text-xs" />
        {h.trace_id ? (
          <button onClick={() => navigate(`/traces?select=${h.trace_id}`)}
            className="flex items-center gap-1 text-xs px-2 py-1 rounded border shrink-0 transition-colors bg-slate-800 border-slate-600 text-slate-400 hover:border-indigo-600 hover:text-indigo-300">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
            </svg>
            Traza
          </button>
        ) : <span className="text-xs px-2 py-1 rounded border border-slate-800 text-slate-700 shrink-0">Sin traza</span>}
      </div>
      {open && (
        <div className="mx-3 mb-3 rounded-lg border border-slate-800 overflow-hidden text-xs">
          <RequestDetailTabs h={h} headers={headers} hasBody={hasBody} />
        </div>
      )}
    </div>
  )
}

function RequestDetailTabs({ h, headers, hasBody }: { h: HistoryEntry; headers: [string,string][]; hasBody: boolean }) {
  const [tab, setTab] = useState<'response'|'request'|'headers'>('response')
  return (
    <>
      <div className="flex border-b border-slate-800 bg-slate-900/80">
        {(['response','request','headers'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${tab===t?'text-slate-200 border-b border-indigo-500':'text-slate-600 hover:text-slate-400'}`}>
            {t==='response'?'Respuesta':t==='request'?'Body enviado':'Headers'}
            {t==='headers'&&headers.length>0&&<span className="ml-1 text-slate-700">({headers.length})</span>}
          </button>
        ))}
        <div className="ml-auto flex items-center pr-2 gap-2">
          <span className={`font-mono font-bold ${h.status>=400?'text-red-400':'text-emerald-400'}`}>{h.status}</span>
          <span className="text-slate-600">{fmtDuration(h.duration_ms)}</span>
          {tab==='response'&&h.response&&<CopyButton text={h.response}/>}
          {tab==='request'&&h.body&&<CopyButton text={h.body}/>}
        </div>
      </div>
      {tab==='response'&&(h.response ? <JsonViewer raw={h.response} maxHeight="240px"/> : <p className="p-3 text-xs text-slate-700 italic">Sin respuesta</p>)}
      {tab==='request'&&(hasBody ? <JsonViewer raw={h.body} maxHeight="240px"/> : <p className="p-3 text-xs text-slate-700 italic">Sin body</p>)}
      {tab==='headers'&&(
        <div className="bg-slate-950 max-h-60 overflow-y-auto">
          {headers.length===0?<p className="p-3 text-slate-700 italic">Sin headers</p>:(
            <table className="w-full text-xs font-mono">
              <tbody>{headers.map(([k,v])=>(
                <tr key={k} className="border-b border-slate-800/40 hover:bg-slate-800/20">
                  <td className="px-3 py-1.5 text-amber-300 whitespace-nowrap align-top w-2/5">{k}</td>
                  <td className="px-3 py-1.5 text-slate-400 break-all">{v}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </>
  )
}

// ── Request Builder ───────────────────────────────────────────────────────────
function RequestBuilder() {
  const { activeTab, updateActive } = useTabs()
  const { sending, sendError, lastResponse, lastTraceId, traceLinking, send, saveRequest } = useHttpClient()
  const { collections, addItem } = useCollections()
  const { envNames, activeEnv, vars, setActiveEnv, substitute } = useEnv()
  const navigate = useNavigate()

  const [curlOpen, setCurlOpen] = useState(false)
  const [curlInput, setCurlInput] = useState('')
  const [curlError, setCurlError] = useState('')
  const [reqTab, setReqTab] = useState<'headers'|'body'>('headers')
  const [saveOpen, setSaveOpen] = useState(false)
  const [saveName, setSaveName] = useState('')
  const [saveColId, setSaveColId] = useState('')

  const tab = activeTab
  if (!tab) return null

  const setField = (patch: object) => updateActive(patch as Parameters<typeof updateActive>[0])

  const setHeader = (i: number, field: 'key'|'value', val: string) =>
    setField({ headers: tab.headers.map((h, ii) => ii === i ? { ...h, [field]: val } : h) })

  const doParseCurl = () => {
    const r = parseCurl(curlInput)
    if (typeof r === 'string') { setCurlError(r); return }
    setCurlError('')
    setField({
      method: r.method, url: r.url, body: r.body,
      headers: Object.entries(r.headers).filter(([k]) => k.toLowerCase() !== 'traceparent').map(([key,value]) => ({key,value})),
    })
    setCurlInput(''); setCurlOpen(false)
  }

  const doSend = () => {
    // Apply {{variable}} substitution from active environment
    const resolvedHeaders = tab.headers.map(h => ({
      key: substitute(h.key),
      value: substitute(h.value),
    }))
    send({
      method: tab.method,
      url: substitute(tab.url),
      body: substitute(tab.body),
      name: tab.name,
      headers: resolvedHeaders,
    })
  }

  const doSaveToCollection = async () => {
    if (!saveName.trim() || !saveColId) return
    await addItem(saveColId, {
      name: saveName,
      method: tab.method,
      url: tab.url,
      headers: Object.fromEntries(tab.headers.filter(h => h.key).map(h => [h.key, h.value])),
      body: tab.body,
    })
    setSaveOpen(false); setSaveName(''); setSaveColId('')
  }

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Environment selector + URL bar */}
      <div className="flex flex-col border-b border-slate-800 shrink-0">
        {/* Env row */}
        <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-900/60 border-b border-slate-800/60">
          <span className="text-xs text-slate-600 shrink-0">Ambiente:</span>
          <select value={activeEnv} onChange={e => setActiveEnv(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-0.5 text-xs text-indigo-300 font-medium focus:outline-none focus:border-indigo-500">
            {envNames.length === 0 && <option value="">Sin ambientes</option>}
            {envNames.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
          {activeEnv && (
            <div className="flex gap-1.5 overflow-x-auto">
              {Object.entries(vars).slice(0, 6).map(([k, v]) => (
                <span key={k} className="text-xs font-mono shrink-0 text-slate-600"
                  title={`${k} = ${v}`}>
                  <span className="text-slate-700">{'{{'}</span>
                  <span className="text-amber-600/70">{k}</span>
                  <span className="text-slate-700">{'}}'}</span>
                </span>
              ))}
              {Object.keys(vars).length > 6 && (
                <span className="text-xs text-slate-700">+{Object.keys(vars).length - 6} más</span>
              )}
            </div>
          )}
        </div>
        {/* URL row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <select value={tab.method} onChange={e => setField({ method: e.target.value })}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs font-mono font-semibold focus:outline-none w-24 shrink-0"
            style={{ color: tab.method === 'GET' ? '#38bdf8' : tab.method === 'DELETE' ? '#f87171' : tab.method === 'PUT' ? '#818cf8' : tab.method === 'PATCH' ? '#c084fc' : '#fbbf24' }}>
            {['GET','POST','PUT','PATCH','DELETE'].map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <input type="text" value={tab.url} onChange={e => setField({ url: e.target.value })}
            onKeyDown={e => e.key === 'Enter' && doSend()}
            placeholder="https://{{base_url}}/api/v1/endpoint"
            className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <CopyButton text={toCurl(tab.method, substitute(tab.url), Object.fromEntries(tab.headers.filter(h=>h.key).map(h=>[h.key,h.value])), substitute(tab.body))} label="cURL" className="shrink-0" />
          <button onClick={doSend} disabled={sending}
            className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors shrink-0">
            {sending ? 'Enviando…' : 'Enviar'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* cURL importer */}
        <div className="mx-3 mt-3 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <button onClick={() => setCurlOpen(o => !o)}
            className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors">
            <span className="text-slate-600">{curlOpen ? '▼' : '▶'}</span>
            <span className="font-mono">$</span> Importar cURL
          </button>
          {curlOpen && (
            <div className="px-4 pb-4 border-t border-slate-800 space-y-2">
              <textarea value={curlInput} onChange={e => setCurlInput(e.target.value)}
                onPaste={() => setTimeout(() => { if (curlInput.trim()) doParseCurl() }, 50)}
                rows={5} placeholder="curl --location 'https://...' --header '...' --data '...'"
                className="w-full mt-2 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-y"
              />
              {curlError && <p className="text-xs text-red-400 font-mono">{curlError}</p>}
              <div className="flex gap-2">
                <button onClick={doParseCurl} className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition-colors">Parsear</button>
                <button onClick={() => { setCurlInput(''); setCurlError(''); setCurlOpen(false) }}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-400 transition-colors">Cancelar</button>
              </div>
            </div>
          )}
        </div>

        {/* Request tabs: Headers / Body */}
        <div className="mx-3 mt-2 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <div className="flex border-b border-slate-800">
            {(['headers','body'] as const).map(t => (
              <button key={t} onClick={() => setReqTab(t)}
                className={`px-4 py-2 text-xs font-medium capitalize transition-colors ${reqTab===t?'text-slate-200 border-b-2 border-indigo-500':'text-slate-500 hover:text-slate-300'}`}>
                {t === 'headers' ? `Headers (${tab.headers.filter(h=>h.key).length})` : 'Body'}
              </button>
            ))}
            {/* Save to collection */}
            <button onClick={() => setSaveOpen(o => !o)}
              className="ml-auto px-3 py-2 text-xs text-slate-600 hover:text-slate-300 transition-colors flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/>
              </svg>
              Guardar en colección
            </button>
          </div>

          {/* Save popover */}
          {saveOpen && (
            <div className="p-3 border-b border-slate-800 bg-slate-800/50 space-y-2">
              <input value={saveName} onChange={e => setSaveName(e.target.value)}
                placeholder="Nombre del request"
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <select value={saveColId} onChange={e => setSaveColId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-indigo-500">
                <option value="">Seleccionar colección…</option>
                {collections.map(c => <option key={c.id} value={c.id}>{c.name} {c.project_name ? `· ${c.project_name}` : ''}</option>)}
              </select>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setSaveOpen(false)} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-300">Cancelar</button>
                <button onClick={doSaveToCollection} disabled={!saveName.trim()||!saveColId}
                  className="text-xs px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors">
                  Guardar
                </button>
              </div>
            </div>
          )}

          {/* Headers panel */}
          {reqTab === 'headers' && (
            <div className="p-3 space-y-1.5">
              {tab.headers.map((h, i) => (
                <div key={i} className="flex gap-1.5">
                  <input value={h.key} onChange={e => setHeader(i, 'key', e.target.value)}
                    placeholder="Header"
                    className="w-2/5 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500"/>
                  <input value={h.value} onChange={e => setHeader(i, 'value', e.target.value)}
                    placeholder="Valor"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500"/>
                  <button onClick={() => setField({ headers: tab.headers.filter((_, ii) => ii !== i) })}
                    className="text-slate-600 hover:text-red-400 text-xs px-1">✕</button>
                </div>
              ))}
              <button onClick={() => setField({ headers: [...tab.headers, { key: '', value: '' }] })}
                className="text-xs text-slate-600 hover:text-slate-400 transition-colors">+ Header</button>
            </div>
          )}

          {/* Body panel */}
          {reqTab === 'body' && (
            <div className="p-3">
              {['POST','PUT','PATCH'].includes(tab.method) ? (
                <textarea value={tab.body} onChange={e => setField({ body: e.target.value })}
                  rows={8} placeholder={'{\n  "key": "value"\n}'}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-none"/>
              ) : (
                <p className="text-xs text-slate-700 italic">No aplica para {tab.method}</p>
              )}
            </div>
          )}
        </div>

        {/* Send error */}
        {sendError && (
          <div className="mx-3 mt-3 bg-red-950/40 border border-red-800/60 rounded-lg p-3">
            <p className="text-xs font-semibold text-red-400 mb-1">Error al enviar</p>
            <p className="text-xs font-mono text-red-300 break-all">{sendError}</p>
            <p className="text-xs text-red-700 mt-1">Verifica que el servicio esté corriendo y la URL sea correcta.</p>
          </div>
        )}

        {/* Response */}
        {lastResponse && (
          <div className={`mx-3 mt-3 mb-3 bg-slate-900 border rounded-lg overflow-hidden ${lastResponse.status >= 400 ? 'border-red-800/50' : 'border-emerald-800/50'}`}>
            <div className="flex items-center gap-3 px-3 py-2 border-b border-slate-800">
              <span className={`text-xs font-mono font-bold ${lastResponse.status >= 400 ? 'text-red-400' : 'text-emerald-400'}`}>{lastResponse.status}</span>
              <span className="text-xs text-slate-500">{fmtDuration(lastResponse.duration_ms)}</span>
              <span className="text-xs text-slate-600">{fmtTime(lastResponse.sent_at)}</span>
              <div className="ml-auto flex items-center gap-2">
                {traceLinking && <span className="text-xs text-slate-500 animate-pulse">⟳ Buscando traza…</span>}
                {lastTraceId && !traceLinking && (
                  <button onClick={() => navigate(`/traces?select=${lastTraceId}`)}
                    className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border bg-indigo-900/40 border-indigo-600/60 text-indigo-300 hover:bg-indigo-800/60 transition-colors">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                    </svg>
                    Ver traza
                  </button>
                )}
                <CopyButton text={toCurl(lastResponse.method, lastResponse.url, lastResponse.headers??{}, lastResponse.body??'')} label="cURL"/>
                <CopyButton text={lastResponse.response}/>
              </div>
            </div>
            <JsonViewer raw={lastResponse.response} maxHeight="280px" />
          </div>
        )}
      </div>
    </div>
  )
}

// ── History list ──────────────────────────────────────────────────────────────
function HistoryList() {
  const { history } = useHttpClient()
  const { openTab } = useTabs()
  const navigate = useNavigate()

  const load = (h: HistoryEntry) => {
    openTab({
      name: h.url,
      method: h.method,
      url: h.url,
      headers: Object.entries(h.headers ?? {})
        .filter(([k]) => k.toLowerCase() !== 'traceparent')
        .map(([key, value]) => ({ key, value })),
      body: h.body ?? '',
    })
    navigate('/projects/http')
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {history.length === 0 && (
        <div className="flex items-center justify-center h-40 text-slate-700 text-xs">Sin peticiones enviadas aún</div>
      )}
      {history.map(h => <HistoryItem key={h.id} h={h} onLoad={() => load(h)} />)}
    </div>
  )
}

// ── Entry point ───────────────────────────────────────────────────────────────
export function HttpClient() {
  const location = useLocation()
  return location.pathname === '/projects/history' ? <HistoryList /> : <RequestBuilder />
}

import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { HistoryEntry, SavedRequest } from '../lib/types'

export interface HttpRequest {
  method: string
  url: string
  headers: { key: string; value: string }[]
  body: string
  name: string
}

// W3C Trace Context helpers
function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)))
    .map(b => b.toString(16).padStart(2, '0')).join('')
}

function buildTraceparent(): { traceId: string; traceparent: string } {
  const traceId = randomHex(16)   // 32 hex chars
  const spanId  = randomHex(8)    // 16 hex chars
  return { traceId, traceparent: `00-${traceId}-${spanId}-01` }
}

// Poll for the trace with exponential back-off, up to ~8 seconds total
async function waitForTrace(traceId: string): Promise<boolean> {
  const delays = [800, 1200, 1500, 2000, 2500]
  for (const ms of delays) {
    await new Promise(r => setTimeout(r, ms))
    const ok = await fetch('/api/traces/' + traceId).then(r => r.ok).catch(() => false)
    if (ok) return true
  }
  return false
}

const SS_RESPONSE = 'trace-a:last-response'
const SS_ERROR    = 'trace-a:send-error'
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

export function useHttpClient() {
  const [saved, setSaved] = useState<SavedRequest[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [sending, setSending] = useState(false)
  const [lastResponse, setLastResponseState] = useState<HistoryEntry | null>(() => ssGet(SS_RESPONSE))
  const [lastTraceId, setLastTraceIdState] = useState<string | null>(() => ssGet(SS_TRACE))
  const [traceLinking, setTraceLinking] = useState(false)
  const [sendError, setSendErrorState] = useState<string | null>(() => ssGet(SS_ERROR))

  const setLastResponse = (v: HistoryEntry | null) => { setLastResponseState(v); v ? ssSet(SS_RESPONSE, v) : ssDel(SS_RESPONSE) }
  const setLastTraceId  = (v: string | null)       => { setLastTraceIdState(v);  v ? ssSet(SS_TRACE, v)    : ssDel(SS_TRACE) }
  const setSendError    = (v: string | null)       => { setSendErrorState(v);    v ? ssSet(SS_ERROR, v)    : ssDel(SS_ERROR) }

  useEffect(() => {
    api.http.saved.list().then(setSaved).catch(() => {})
    api.http.history().then(setHistory).catch(() => {})
  }, [])

  const send = useCallback(async (req: HttpRequest) => {
    if (!req.url) return
    setSending(true)
    setLastTraceId(null)
    setTraceLinking(false)
    setSendError(null)
    try {
      const headers: Record<string, string> = {}
      req.headers.forEach(h => { if (h.key) headers[h.key] = h.value })

      const { traceId, traceparent } = buildTraceparent()
      headers['traceparent'] = traceparent

      const result = await api.http.send({ method: req.method, url: req.url, headers, body: req.body })

      // Backend returns { error: "..." } when the outbound request fails
      if ('error' in result && typeof (result as { error: string }).error === 'string') {
        setSendError((result as { error: string }).error)
        return
      }

      const entry = result as HistoryEntry
      setLastResponse(entry)
      setHistory(prev => [entry, ...prev.slice(0, 99)])

      // Search for trace in the background — update both history entry and last trace state
      setTraceLinking(true)
      waitForTrace(traceId).then(found => {
        setTraceLinking(false)
        if (!found) return
        setLastTraceId(traceId)
        api.http.linkTrace(entry.id, traceId).catch(() => {})
        setHistory(prev => prev.map(e => e.id === entry.id ? { ...e, trace_id: traceId } : e))
      })
    } finally {
      setSending(false)
    }
  }, [])

  const saveRequest = useCallback(async (req: HttpRequest) => {
    const headers: Record<string, string> = {}
    // Exclude traceparent — it's auto-generated fresh on every send
    req.headers.forEach(h => { if (h.key && h.key.toLowerCase() !== 'traceparent') headers[h.key] = h.value })
    const result = await api.http.saved.save({
      name: req.name || req.url,
      method: req.method, url: req.url, headers, body: req.body,
    })
    setSaved(prev => [result, ...prev.filter(s => s.id !== result.id)])
  }, [])

  const deleteSaved = useCallback(async (id: string) => {
    await api.http.saved.delete(id)
    setSaved(prev => prev.filter(s => s.id !== id))
  }, [])

  return { saved, history, sending, sendError, lastResponse, lastTraceId, traceLinking, send, saveRequest, deleteSaved }
}

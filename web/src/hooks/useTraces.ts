import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { Trace, TraceSummary } from '../lib/types'

export function useTraces(active: boolean) {
  const [traces, setTraces] = useState<TraceSummary[]>([])
  const [selected, setSelectedState] = useState<Trace | null>(null)
  const selectedIdRef = useRef<string | null>(null)

  const load = useCallback(async () => {
    const list = await api.traces.list().catch(() => [] as TraceSummary[])
    setTraces(list)
    if (selectedIdRef.current && list.find(t => t.trace_id === selectedIdRef.current)) {
      const detail = await api.traces.get(selectedIdRef.current).catch(() => null)
      if (detail) setSelectedState(detail)
    }
  }, [])

  useEffect(() => {
    if (!active) return
    load()
    const id = setInterval(load, 2000)
    return () => clearInterval(id)
  }, [active, load])

  const selectTrace = useCallback(async (traceId: string) => {
    selectedIdRef.current = traceId
    const detail = await api.traces.get(traceId).catch(() => null)
    if (detail) setSelectedState(detail)
  }, [])

  const clearTraces = useCallback(async () => {
    await api.traces.clear()
    setTraces([])
    setSelectedState(null)
    selectedIdRef.current = null
  }, [])

  return { traces, selected, selectTrace, clearTraces, reload: load }
}

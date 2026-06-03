import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { LogLine, ProjectStatus } from '../lib/types'

export function useProjects(active: boolean) {
  const [projects, setProjects] = useState<ProjectStatus[]>([])

  const load = useCallback(async () => {
    const list = await api.projects.list().catch(() => [] as ProjectStatus[])
    setProjects(list)
  }, [])

  useEffect(() => {
    if (!active) return
    load()
    const id = setInterval(load, 3000)
    return () => clearInterval(id)
  }, [active, load])

  const start = useCallback(async (name: string, env: string) => {
    await api.projects.start(name, env)
    await load()
  }, [load])

  const stop = useCallback(async (name: string) => {
    await api.projects.stop(name)
    await load()
  }, [load])

  return { projects, start, stop, reload: load }
}

export function useLogs(projectName: string | null, isRunning: boolean) {
  const [logs, setLogs] = useState<LogLine[]>([])
  const esRef = useRef<EventSource | null>(null)

  useEffect(() => {
    // Always clear logs immediately when project changes
    setLogs([])

    if (!projectName) {
      esRef.current?.close()
      return
    }

    esRef.current?.close()
    // Whether running or stopped, connect to the logs endpoint:
    // - Running  → live SSE stream (stays open)
    // - Stopped  → historical snapshot (server closes after sending last logs)
    const es = new EventSource(`/api/projects/${projectName}/logs`)
    esRef.current = es

    es.onmessage = (e) => {
      try {
        const line: LogLine = JSON.parse(e.data)
        setLogs(prev => prev.length >= 1000 ? [...prev.slice(1), line] : [...prev, line])
      } catch { /* ignore */ }
    }

    // On error/close: just close, keep existing logs displayed
    es.onerror = () => {
      es.close()
      esRef.current = null
    }

    return () => {
      es.close()
      esRef.current = null
    }
  // Re-run when project changes OR when isRunning flips to true (new run started)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectName, isRunning])

  const clear = useCallback(() => setLogs([]), [])
  return { logs, clear }
}

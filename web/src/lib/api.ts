import type { GlobalConfig, HistoryEntry, ProjectConfig, SavedRequest, Trace, TraceSummary, ProjectStatus } from './types'

const get = <T>(url: string) => fetch(url).then(r => r.json() as Promise<T>)
const del = (url: string) => fetch(url, { method: 'DELETE' })
const post = <T>(url: string, body?: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json() as Promise<T>)
const patch = <T>(url: string, body: unknown) =>
  fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json() as Promise<T>)

export const api = {
  traces: {
    list: () => get<TraceSummary[]>('/api/traces'),
    get: (id: string) => get<Trace>('/api/traces/' + id),
    clear: () => del('/api/traces'),
  },
  projects: {
    list: () => get<ProjectStatus[]>('/api/projects'),
    start: (name: string, env: string) => fetch(`/api/projects/${name}/start?env=${env}`, { method: 'POST' }),
    stop: (name: string) => fetch(`/api/projects/${name}/stop`, { method: 'POST' }),
    delete: (name: string) => del('/api/projects/' + name),
    upsert: (p: ProjectConfig) => post<ProjectStatus[]>('/api/projects', p),
  },
  config: {
    get: () => get<GlobalConfig>('/api/config'),
    patch: (body: Partial<{ projects_dir: string; envs: Record<string, Record<string, string>> }>) =>
      patch<GlobalConfig>('/api/config', body),
  },
  http: {
    send: (req: { method: string; url: string; headers: Record<string, string>; body: string }) =>
      post<HistoryEntry>('/api/http/send', req),
    saved: {
      list: () => get<SavedRequest[]>('/api/http/saved'),
      save: (r: Omit<SavedRequest, 'id' | 'saved_at'>) => post<SavedRequest>('/api/http/saved', r),
      delete: (id: string) => del('/api/http/saved/' + id),
    },
    history: () => get<HistoryEntry[]>('/api/http/history'),
    linkTrace: (historyId: string, traceId: string) =>
      fetch(`/api/http/history/${historyId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trace_id: traceId }) }),
  },
}

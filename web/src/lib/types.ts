export interface TraceSummary {
  trace_id: string
  service_name: string
  root_op: string
  start_time: string
  duration_ms: number
  span_count: number
  db_span_count: number
}

export interface Span {
  span_id: string
  parent_span_id: string
  trace_id: string
  name: string
  service_name: string
  start_time: string
  duration_ms: number
  attributes: Record<string, unknown>
  status_code: number
  status_message: string
  kind: number
  is_db: boolean
  db_statement?: string
  db_assembled?: string
  db_system?: string
  db_params?: string[]
}

export interface Trace extends TraceSummary {
  spans: Span[]
}

export interface ProjectStatus {
  name: string
  path: string
  port: number
  status: 'running' | 'stopped' | 'error'
  env?: string
  started?: string
  envs: string[]
  cmd: string
}

export interface ProjectConfig {
  name: string
  path: string
  cmd: string
  port: number
  port_env?: string
  envs: Record<string, Record<string, string>>
}

export interface GlobalConfig {
  projects_dir: string
  envs: Record<string, Record<string, string>>
  projects: ProjectConfig[]
}

export interface SavedRequest {
  id: string
  name: string
  method: string
  url: string
  headers: Record<string, string>
  body: string
  saved_at: string
}

export interface HistoryEntry {
  id: string
  method: string
  url: string
  headers: Record<string, string>
  body: string
  status: number
  response: string
  duration_ms: number
  sent_at: string
  trace_id?: string
}

export interface LogLine {
  time: string
  text: string
  is_error: boolean
}

export interface RequestItem {
  id: string
  name: string
  method: string
  url: string
  headers: Record<string, string>
  body: string
  description?: string
}

export interface Collection {
  id: string
  name: string
  project_name: string
  items: RequestItem[]
  created_at: string
}

export interface Tab {
  id: string
  name: string
  method: string
  url: string
  headers: { key: string; value: string }[]
  body: string
  collectionId?: string
  itemId?: string
  isDirty: boolean
}

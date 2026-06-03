import { useRef, useState } from 'react'
import { useCollections } from '../../hooks/useCollections'
import { useTabs } from '../../contexts/TabsContext'
import { parsePostmanCollection } from '../../lib/postman'
import { fetchAndParseOpenAPI, parseOpenAPISpec } from '../../lib/openapi'
import type { ProjectStatus } from '../../lib/types'

const METHOD_COLOR: Record<string, string> = {
  GET: 'text-sky-400', POST: 'text-amber-400', PUT: 'text-indigo-400',
  PATCH: 'text-purple-400', DELETE: 'text-red-400',
}

interface ImportModalProps {
  projects: ProjectStatus[]
  onImport: (projectName: string) => Promise<void>
  onClose: () => void
}

function ImportModal({ projects, onImport, onClose }: ImportModalProps) {
  const [mode, setMode] = useState<'postman' | 'openapi-url' | 'openapi-file'>('postman')
  const [project, setProject] = useState(projects[0]?.name ?? '')
  const [url, setUrl] = useState('')
  const [json, setJson] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const { importCollection } = useCollections()

  const doImport = async () => {
    setError(''); setLoading(true)
    try {
      let col
      if (mode === 'postman') {
        if (!json.trim()) { setError('Pega el JSON de la colección'); return }
        col = parsePostmanCollection(JSON.parse(json), project)
      } else if (mode === 'openapi-url') {
        if (!url.trim()) { setError('Ingresa la URL del spec'); return }
        col = await fetchAndParseOpenAPI(url, project)
      } else {
        if (!json.trim()) { setError('Pega el JSON del spec'); return }
        col = parseOpenAPISpec(JSON.parse(json), project)
      }
      await importCollection(col)
      onClose()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error al importar')
    } finally { setLoading(false) }
  }

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const reader = new FileReader()
    reader.onload = ev => setJson(ev.target?.result as string ?? '')
    reader.readAsText(f)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <span className="text-sm font-semibold text-slate-200">Importar colección</span>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-300 text-lg">×</button>
        </div>
        <div className="px-5 py-4 space-y-4">
          {/* Source tabs */}
          <div className="flex gap-1 p-1 bg-slate-800 rounded-lg">
            {([['postman','Postman v2.1'],['openapi-url','Swagger URL'],['openapi-file','OpenAPI JSON']] as const).map(([v,l]) => (
              <button key={v} onClick={() => setMode(v)}
                className={`flex-1 py-1.5 text-xs rounded transition-colors ${mode === v ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}>
                {l}
              </button>
            ))}
          </div>

          {/* Project */}
          <div>
            <label className="text-xs text-slate-500 block mb-1">Asociar al proyecto</label>
            <select value={project} onChange={e => setProject(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500">
              <option value="">Sin proyecto (global)</option>
              {projects.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
          </div>

          {/* Input */}
          {mode === 'openapi-url' ? (
            <div>
              <label className="text-xs text-slate-500 block mb-1">URL del spec (Swagger/OpenAPI)</label>
              <input type="text" value={url} onChange={e => setUrl(e.target.value)}
                placeholder="http://localhost:8091/swagger/doc.json"
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-500">
                  {mode === 'postman' ? 'JSON de la colección Postman' : 'JSON del spec OpenAPI'}
                </label>
                <button onClick={() => fileRef.current?.click()} className="text-xs text-indigo-400 hover:text-indigo-300">
                  ↑ Cargar archivo
                </button>
                <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={onFile} />
              </div>
              <textarea value={json} onChange={e => setJson(e.target.value)}
                rows={8} placeholder="Pega el JSON aquí..."
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
          )}

          {error && <p className="text-xs text-red-400 font-mono">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-800">
          <button onClick={onClose} className="text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 transition-colors">Cancelar</button>
          <button onClick={doImport} disabled={loading}
            className="text-xs px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium transition-colors">
            {loading ? 'Importando…' : 'Importar'}
          </button>
        </div>
      </div>
    </div>
  )
}

interface Props {
  projects: ProjectStatus[]
}

export function CollectionsPanel({ projects }: Props) {
  const [projectFilter, setProjectFilter] = useState('')
  const { collections, create, rename, remove, deleteItem } = useCollections(projectFilter || undefined)
  const { openTab } = useTabs()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [showImport, setShowImport] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameVal, setRenameVal] = useState('')

  const toggle = (id: string) => setExpanded(p => ({ ...p, [id]: !p[id] }))

  const handleCreate = async () => {
    if (!newColName.trim()) return
    const col = await create(newColName.trim(), projectFilter)
    setNewColName('')
    setExpanded(p => ({ ...p, [col.id]: true }))
  }

  return (
    <div className="flex flex-col h-full bg-slate-900/40 border-r border-slate-800">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800 shrink-0">
        <select value={projectFilter} onChange={e => setProjectFilter(e.target.value)}
          className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-indigo-500">
          <option value="">Todos los proyectos</option>
          {projects.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
        <button onClick={() => setShowImport(true)} title="Importar"
          className="p-1 text-slate-500 hover:text-indigo-400 transition-colors" >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
          </svg>
        </button>
      </div>

      {/* Collection list */}
      <div className="flex-1 overflow-y-auto py-1">
        {collections.length === 0 && (
          <p className="text-xs text-slate-700 text-center mt-6 px-3">
            Sin colecciones. Crea una o importa desde Postman/Swagger.
          </p>
        )}
        {collections.map(col => (
          <div key={col.id}>
            {/* Collection header */}
            <div className="flex items-center gap-1 px-2 py-1 hover:bg-slate-800/50 group cursor-pointer"
              onClick={() => toggle(col.id)}>
              <span className="text-slate-600 text-xs w-3">{expanded[col.id] ? '▼' : '▶'}</span>
              {renaming === col.id ? (
                <input autoFocus value={renameVal} onChange={e => setRenameVal(e.target.value)}
                  onBlur={() => { rename(col.id, renameVal); setRenaming(null) }}
                  onKeyDown={e => { if (e.key === 'Enter') { rename(col.id, renameVal); setRenaming(null) } if (e.key === 'Escape') setRenaming(null) }}
                  onClick={e => e.stopPropagation()}
                  className="flex-1 bg-slate-700 rounded px-1.5 text-xs text-slate-200 focus:outline-none"
                />
              ) : (
                <span className="flex-1 text-xs font-medium text-slate-300 truncate">{col.name}</span>
              )}
              <div className="hidden group-hover:flex gap-0.5" onClick={e => e.stopPropagation()}>
                <button onClick={() => { setRenaming(col.id); setRenameVal(col.name) }}
                  className="p-0.5 text-slate-600 hover:text-slate-300 rounded transition-colors" title="Renombrar">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                </button>
                <button onClick={() => { if (confirm(`¿Eliminar "${col.name}"?`)) remove(col.id) }}
                  className="p-0.5 text-slate-600 hover:text-red-400 rounded transition-colors" title="Eliminar">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                </button>
              </div>
              {col.project_name && (
                <span className="text-xs text-slate-700 shrink-0">{col.project_name}</span>
              )}
            </div>

            {/* Items */}
            {expanded[col.id] && col.items.map(item => (
              <div key={item.id}
                onClick={() => openTab({
                  name: item.name,
                  method: item.method,
                  url: item.url,
                  headers: Object.entries(item.headers ?? {}).map(([key, value]) => ({ key, value })),
                  body: item.body ?? '',
                  collectionId: col.id,
                  itemId: item.id,
                  isDirty: false,
                })}
                className="flex items-center gap-2 pl-6 pr-2 py-1 hover:bg-slate-800/60 cursor-pointer group">
                <span className={`text-xs font-mono font-semibold w-12 shrink-0 ${METHOD_COLOR[item.method] ?? 'text-slate-400'}`}>
                  {item.method}
                </span>
                <span className="text-xs text-slate-400 truncate flex-1">{item.name}</span>
                <button onClick={e => { e.stopPropagation(); deleteItem(col.id, item.id) }}
                  className="hidden group-hover:block p-0.5 text-slate-700 hover:text-red-400 rounded transition-colors">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </div>
            ))}
            {expanded[col.id] && col.items.length === 0 && (
              <p className="pl-6 py-1 text-xs text-slate-700">Sin requests</p>
            )}
          </div>
        ))}
      </div>

      {/* New collection input */}
      <div className="px-2 py-2 border-t border-slate-800 shrink-0">
        <div className="flex gap-1">
          <input value={newColName} onChange={e => setNewColName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleCreate()}
            placeholder="Nueva colección..."
            className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
          />
          <button onClick={handleCreate} disabled={!newColName.trim()}
            className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs text-white transition-colors">
            +
          </button>
        </div>
      </div>

      {showImport && (
        <ImportModal projects={projects} onImport={async () => {}} onClose={() => setShowImport(false)} />
      )}
    </div>
  )
}

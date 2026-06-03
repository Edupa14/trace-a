import React, { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CollectionsPanel } from '../components/projects/CollectionsPanel'
import { TabBar } from '../components/projects/TabBar'
import { api } from '../lib/api'
import { useProjects } from '../hooks/useProjects'
import type { GlobalConfig, ProjectConfig, ProjectStatus } from '../lib/types'

// ── Project modal ─────────────────────────────────────────────────────────────
interface EnvEntry { name: string; vars: { key: string; value: string }[] }
interface EditState { _isNew: boolean; name: string; path: string; cmd: string; port: number; portEnv?: string; envsList: EnvEntry[] }

function ProjectModal({ initial, globalEnvs, globalEnvVars, onSave, onDelete, onClose }: {
  initial: EditState
  globalEnvs: string[]
  globalEnvVars: Record<string, Record<string, string>>
  onSave: (p: ProjectConfig) => Promise<void>
  onDelete?: (name: string) => Promise<void>
  onClose: () => void
}) {
  const [s, setS] = useState(initial)

  const getEntry = (envName: string) => s.envsList.find(e => e.name === envName) ?? { name: envName, vars: [] }
  const setVarInEnv = (envName: string, vi: number, field: 'key' | 'value', val: string) => {
    setS(prev => {
      const envsList = prev.envsList.some(e => e.name === envName)
        ? prev.envsList.map(e => e.name === envName ? { ...e, vars: e.vars.map((v, i) => i === vi ? { ...v, [field]: val } : v) } : e)
        : [...prev.envsList, { name: envName, vars: [{ key: '', value: '' }] }]
      return { ...prev, envsList }
    })
  }
  const addVarToEnv = (envName: string) => {
    setS(prev => {
      const exists = prev.envsList.find(e => e.name === envName)
      const envsList = exists
        ? prev.envsList.map(e => e.name === envName ? { ...e, vars: [...e.vars, { key: '', value: '' }] } : e)
        : [...prev.envsList, { name: envName, vars: [{ key: '', value: '' }] }]
      return { ...prev, envsList }
    })
  }
  const removeVarFromEnv = (envName: string, vi: number) => {
    setS(prev => ({ ...prev, envsList: prev.envsList.map(e => e.name === envName ? { ...e, vars: e.vars.filter((_, i) => i !== vi) } : e) }))
  }

  const handleSave = async () => {
    const envs: Record<string, Record<string, string>> = {}
    s.envsList.filter(e => e.name.trim()).forEach(e => {
      envs[e.name] = {}
      e.vars.filter(kv => kv.key.trim()).forEach(kv => { envs[e.name][kv.key] = kv.value })
    })
    await onSave({ name: s.name, path: s.path, cmd: s.cmd, port: s.port, port_env: s.portEnv || '', envs })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <span className="text-sm font-semibold text-slate-200">{s._isNew ? 'Nuevo proyecto' : `Editar · ${s.name}`}</span>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-300 text-lg leading-none">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Nombre</label>
              <input type="text" value={s.name} onChange={e => setS(p => ({ ...p, name: e.target.value }))} disabled={!s._isNew}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50" placeholder="mi-servicio" />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Puerto</label>
              <input type="number" value={s.port} onChange={e => setS(p => ({ ...p, port: +e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" placeholder="8080" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Ruta</label>
            <input type="text" value={s.path} onChange={e => setS(p => ({ ...p, path: e.target.value }))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500" placeholder="~/Proyectos/mi-servicio" />
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Comando</label>
            <input type="text" value={s.cmd} onChange={e => setS(p => ({ ...p, cmd: e.target.value }))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500" placeholder="go run ." />
          </div>
          {/* Port env shortcut */}
          <div>
            <label className="text-xs text-slate-500 block mb-1">
              Variable de puerto{' '}
              <span className="text-slate-700">(ej: RK_GIN_0_PORT)</span>
            </label>
            <input type="text" value={s.portEnv ?? ''} onChange={e => setS(p => ({ ...p, portEnv: e.target.value }))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-amber-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              placeholder="RK_GIN_0_PORT" />
            <p className="text-xs text-slate-700 mt-0.5">Si se define, trace-a lee esta variable para conocer el puerto real del servicio.</p>
          </div>

          {/* Per-project env var overrides */}
          {globalEnvs.length === 0 ? (
            <p className="text-xs text-slate-600">Define ambientes globales en la pestaña Ambientes.</p>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Overrides por proyecto
                </div>
                <span className="text-xs text-slate-600">sobreescriben las vars globales</span>
              </div>
              <p className="text-xs text-slate-600 mb-3">
                Útil para correr varios servicios en paralelo con puertos distintos, o para
                reemplazar <code className="text-slate-500">&#35;&#123;Release.Name&#125;</code> con{' '}
                <code className="text-slate-500">RK_APP_NAME</code>.
              </p>
              <div className="space-y-3">
                {globalEnvs.map(envName => {
                  const entry = getEntry(envName)
                  const inherited = globalEnvVars?.[envName] ?? {}
                  const inheritedKeys = Object.keys(inherited)
                  const [showInherited, setShowInherited] = React.useState(false)
                  return (
                    <div key={envName} className="bg-slate-950/60 border border-slate-800 rounded-lg overflow-hidden">
                      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800/60">
                        <span className="text-xs font-mono font-semibold text-indigo-300 flex-1">{envName}</span>
                        {inheritedKeys.length > 0 && (
                          <button onClick={() => setShowInherited(v => !v)}
                            className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
                            {showInherited ? '▼' : '▶'} {inheritedKeys.length} heredadas del global
                          </button>
                        )}
                      </div>
                      {showInherited && (
                        <div className="px-3 py-2 border-b border-slate-800/40 bg-slate-900/40">
                          {inheritedKeys.map(k => (
                            <div key={k} className="flex gap-2 py-0.5 text-xs font-mono">
                              <span className="text-slate-600 w-2/5 truncate">{k}</span>
                              <span className="text-slate-700 px-1">=</span>
                              <span className="text-slate-700 truncate flex-1">{inherited[k]}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="p-3 space-y-1.5">
                        {entry.vars.map((kv, vi) => (
                          <div key={vi} className="flex gap-1.5">
                            <input type="text" value={kv.key} onChange={e => setVarInEnv(envName, vi, 'key', e.target.value)}
                              placeholder="VARIABLE" className="w-2/5 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-amber-300 placeholder-slate-700 focus:outline-none focus:border-indigo-500" />
                            <input type="text" value={kv.value} onChange={e => setVarInEnv(envName, vi, 'value', e.target.value)}
                              placeholder="valor" className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-300 placeholder-slate-700 focus:outline-none focus:border-indigo-500" />
                            <button onClick={() => removeVarFromEnv(envName, vi)} className="text-slate-700 hover:text-red-400 text-xs px-1">✕</button>
                          </div>
                        ))}
                        <button onClick={() => addVarToEnv(envName)} className="text-xs text-slate-600 hover:text-slate-400 transition-colors">+ Override</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800">
          {!s._isNew && onDelete && (
            <button onClick={() => { if (confirm(`¿Eliminar "${s.name}"?`)) onDelete(s.name).then(onClose) }}
              className="text-xs px-3 py-1.5 rounded bg-red-900/30 hover:bg-red-900/60 border border-red-800/50 text-red-400 transition-colors">
              Eliminar proyecto
            </button>
          )}
          <div className="flex gap-2 ml-auto">
            <button onClick={onClose} className="text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 transition-colors">Cancelar</button>
            <button onClick={handleSave} className="text-xs px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors">Guardar</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Project sidebar ───────────────────────────────────────────────────────────
function ProjectItem({ p, selected, selectedEnv, onEnvChange, onSelect, onStart, onStop, onEdit, onDelete }: {
  p: ProjectStatus
  selected: boolean
  selectedEnv: string
  onEnvChange: (env: string) => void
  onSelect: () => void
  onStart: () => void
  onStop: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className={`border-b border-slate-800/50 transition-colors ${selected ? 'bg-indigo-950/20 border-l-2 border-l-indigo-600' : 'border-l-2 border-l-transparent'}`}>
      <div
        onClick={onSelect}
        className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1 cursor-pointer hover:bg-slate-800/30 transition-colors"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`text-xs ${p.status === 'running' ? 'text-emerald-400' : 'text-slate-600'}`}>●</span>
            <span className={`text-xs font-medium truncate ${selected ? 'text-indigo-300' : 'text-slate-200'}`}>{p.name}</span>
          </div>
          <div className="text-xs text-slate-600 mt-0.5">{p.status === 'running' ? `corriendo · ${p.env}` : 'detenido'}</div>
        </div>
        <div className="flex gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
          <button onClick={onEdit} className="text-slate-600 hover:text-slate-300 transition-colors p-1 rounded hover:bg-slate-700" title="Editar">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
          </button>
          <button onClick={onDelete} className="text-slate-600 hover:text-red-400 transition-colors p-1 rounded hover:bg-red-900/30" title="Eliminar">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>
      <div className="flex gap-2 px-3 pb-2.5" onClick={e => e.stopPropagation()}>
        {p.status !== 'running' ? (
          <>
            <select value={selectedEnv} onChange={e => onEnvChange(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-indigo-500">
              {(p.envs?.length ? p.envs : ['local']).map(e => <option key={e}>{e}</option>)}
            </select>
            <button onClick={onStart}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium transition-colors">
              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path d="M6.3 2.84A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.27l9.344-5.891a1.5 1.5 0 000-2.538L6.3 2.84z" /></svg>
              Iniciar
            </button>
          </>
        ) : (
          <button onClick={onStop}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-800/70 hover:bg-red-700 text-white text-xs font-medium transition-colors">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" rx="1" /></svg>
            Detener
          </button>
        )}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
// Small wrappers that hide themselves on non-HTTP routes
function HttpCollectionsPanel({ projects }: { projects: import('../lib/types').ProjectStatus[] }) {
  const loc = useLocation()
  const isHttp = loc.pathname === '/projects/http' || loc.pathname === '/projects/history'
  if (!isHttp) return null
  return <div className="w-56 shrink-0 border-r border-slate-800"><CollectionsPanel projects={projects} /></div>
}

function HttpTabBar() {
  const loc = useLocation()
  if (loc.pathname !== '/projects/http') return null
  return <TabBar />
}

export function ProjectsPage() {
  const navigate = useNavigate()
  const { projects, start, stop, reload } = useProjects(true)
  const [selectedEnvs, setSelectedEnvs] = useState<Record<string, string>>({})
  const [selectedProject, setSelectedProject] = useState<string | null>(null)
  const [modal, setModal] = useState<EditState | null>(null)
  const [globalConfig, setGlobalConfig] = useState<GlobalConfig | null>(null)

  useEffect(() => {
    api.config.get().then(setGlobalConfig).catch(() => {})
  }, [])

  const globalEnvNames = globalConfig ? Object.keys(globalConfig.envs ?? {}) : []

  const selectProject = (name: string) => {
    setSelectedProject(name)
    navigate('/projects/logs')
  }

  const handleStart = async (name: string) => {
    const env = selectedEnvs[name] || projects.find(p => p.name === name)?.envs?.[0] || 'local'
    await start(name, env)
    selectProject(name)
  }

  const handleEdit = async (name: string) => {
    const cfg = await api.config.get()
    setGlobalConfig(cfg)
    const p = cfg.projects?.find(pp => pp.name === name)
    if (!p) return
    const envNames = Object.keys(cfg.envs ?? {})
    const envsList = envNames.map(envName => ({
      name: envName,
      vars: Object.entries(p.envs?.[envName] ?? {}).map(([key, value]) => ({ key, value })),
    }))
    setModal({ _isNew: false, name: p.name, path: p.path, cmd: p.cmd, port: p.port, portEnv: p.port_env || '', envsList })
  }

  const handleSave = async (p: ProjectConfig) => {
    await api.projects.upsert(p)
    await reload()
    await api.config.get().then(setGlobalConfig)
  }

  const handleDelete = async (name: string) => {
    await api.projects.delete(name)
    await reload()
  }

  const tabs = [
    { to: '/projects/logs', label: 'Logs' },
    { to: '/projects/http', label: 'HTTP Client' },
    { to: '/projects/history', label: 'Historial' },
    { to: '/projects/envs', label: 'Ambientes' },
  ]

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-800 flex flex-col bg-slate-900/30">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Proyectos</span>
          <div className="flex gap-1">
            <button onClick={() => {
              const envsList = globalEnvNames.map(n => ({ name: n, vars: [] }))
              setModal({ _isNew: true, name: '', path: '', cmd: 'go run .', port: 8080, envsList })
            }} title="Agregar" className="text-slate-600 hover:text-indigo-400 transition-colors text-sm px-1">＋</button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {projects.length === 0 && (
            <div className="p-4 text-xs text-slate-600">
              Crea <code className="text-slate-500">projects.yaml</code> en trace-a
            </div>
          )}
          {projects.map(p => (
            <ProjectItem key={p.name} p={p}
              selected={selectedProject === p.name}
              selectedEnv={selectedEnvs[p.name] || p.envs?.[0] || 'local'}
              onEnvChange={env => setSelectedEnvs(prev => ({ ...prev, [p.name]: env }))}
              onSelect={() => selectProject(p.name)}
              onStart={() => handleStart(p.name)}
              onStop={() => stop(p.name)}
              onEdit={() => handleEdit(p.name)}
              onDelete={() => { if (confirm(`¿Eliminar "${p.name}"?`)) handleDelete(p.name) }}
            />
          ))}
        </div>
      </aside>

      {/* Right panel */}
      <div className="flex-1 flex overflow-hidden">

        {/* Collections panel — only visible on HTTP client */}
        <HttpCollectionsPanel projects={projects} />

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-tabs */}
          <div className="flex border-b border-slate-800 bg-slate-900/50 shrink-0">
            {tabs.map(t => (
              <NavLink key={t.to} to={t.to}
                className={({ isActive }) =>
                  `px-4 py-2 text-xs font-medium transition-colors ${isActive ? 'border-b-2 border-indigo-500 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`
                }>
                {t.label}
                {t.to === '/projects/logs' && selectedProject ? ` · ${selectedProject}` : ''}
              </NavLink>
            ))}
          </div>
          {/* Tab bar only on HTTP client */}
          <HttpTabBar />
          {/* Sub-page content */}
          <Outlet context={{
            selectedProject,
            setSelectedProject,
            isRunning: (name: string) => projects.find(p => p.name === name)?.status === 'running',
          }} />
        </div>
      </div>

      {/* Modal */}
      {modal && (
        <ProjectModal
          initial={modal}
          globalEnvs={globalEnvNames}
          globalEnvVars={globalConfig?.envs ?? {}}
          onSave={handleSave}
          onDelete={modal._isNew ? undefined : handleDelete}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}

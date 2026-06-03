import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

// Parse KEY=VALUE lines (ignores comments and blank lines)
function parseEnvText(text: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    const val = line.slice(eq + 1).trim()
    if (key) result[key] = val
  }
  return result
}

// Format Record to KEY=VALUE text
function formatEnvText(vars: Record<string, string>): string {
  return Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n')
}

interface EnvCard {
  name: string
  text: string   // raw textarea content
  editing: boolean
}

export function EnvsPanel() {
  const [cards, setCards] = useState<EnvCard[]>([])
  const [projectsDir, setProjectsDir] = useState('')
  const [saved, setSaved] = useState(false)
  const [newEnvName, setNewEnvName] = useState('')

  useEffect(() => {
    api.config.get().then(cfg => {
      setProjectsDir(cfg.projects_dir || '')
      setCards(
        Object.entries(cfg.envs ?? {}).map(([name, vars]) => ({
          name,
          text: formatEnvText(vars),
          editing: false,
        }))
      )
    }).catch(() => {})
  }, [])

  const updateCard = (idx: number, patch: Partial<EnvCard>) =>
    setCards(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c))

  const removeCard = (idx: number) =>
    setCards(prev => prev.filter((_, i) => i !== idx))

  const addEnv = () => {
    const name = newEnvName.trim()
    if (!name || cards.find(c => c.name === name)) return
    setCards(prev => [...prev, { name, text: '', editing: true }])
    setNewEnvName('')
  }

  const save = async () => {
    const envs: Record<string, Record<string, string>> = {}
    cards.filter(c => c.name.trim()).forEach(c => {
      envs[c.name] = parseEnvText(c.text)
    })
    await api.config.patch({ projects_dir: projectsDir, envs })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    // Close all editing
    setCards(prev => prev.map(c => ({ ...c, editing: false })))
  }

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div className="max-w-2xl space-y-4">

        {/* Projects dir */}
        <div>
          <label className="text-xs text-slate-500 block mb-1">Carpeta base de proyectos</label>
          <input type="text" value={projectsDir} onChange={e => setProjectsDir(e.target.value)}
            placeholder="~/Proyectos/Alicorp"
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <p className="text-xs text-slate-500">
          Variables compartidas por todos los proyectos. Formato <code className="text-slate-400">KEY=valor</code> — una por línea. Las líneas con <code className="text-slate-400">#</code> son ignoradas.
        </p>

        {/* Env cards */}
        {cards.map((card, idx) => {
          const parsed = parseEnvText(card.text)
          const count = Object.keys(parsed).length
          return (
            <div key={idx} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center gap-3 px-4 py-2.5 border-b border-slate-800">
                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                <span className="flex-1 text-sm font-semibold text-indigo-300">{card.name}</span>
                <span className="text-xs text-slate-600">{count} variable{count !== 1 ? 's' : ''}</span>
                <button
                  onClick={() => updateCard(idx, { editing: !card.editing })}
                  className={`text-xs px-2 py-1 rounded border transition-colors ${
                    card.editing
                      ? 'bg-slate-700 border-slate-600 text-slate-300'
                      : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {card.editing ? 'Cerrar' : 'Editar'}
                </button>
                <button
                  onClick={() => removeCard(idx)}
                  className="text-slate-700 hover:text-red-400 transition-colors p-0.5 rounded hover:bg-red-900/20"
                  title="Eliminar ambiente"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Editor */}
              {card.editing && (
                <div className="p-3 border-b border-slate-800/60">
                  <textarea
                    value={card.text}
                    onChange={e => updateCard(idx, { text: e.target.value })}
                    rows={Math.max(4, card.text.split('\n').length + 1)}
                    placeholder={'DB_HOST=localhost\nDB_PORT=5432\n# comentario ignorado\nDEBUG=true'}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-300 placeholder-slate-700 focus:outline-none focus:border-indigo-500 resize-none leading-relaxed"
                    spellCheck={false}
                  />
                </div>
              )}

              {/* Parsed list */}
              {count > 0 ? (
                <div className="divide-y divide-slate-800/40">
                  {Object.entries(parsed).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-0 px-4 py-1.5 text-xs font-mono">
                      <span className="text-amber-300 w-2/5 truncate">{k}</span>
                      <span className="text-slate-600 px-1">=</span>
                      <span className="text-slate-400 flex-1 truncate">{v || <em className="text-slate-700">vacío</em>}</span>
                    </div>
                  ))}
                </div>
              ) : (
                !card.editing && (
                  <div className="px-4 py-3 text-xs text-slate-700 italic">
                    Sin variables — haz click en Editar para agregar
                  </div>
                )
              )}
            </div>
          )
        })}

        {cards.length === 0 && (
          <p className="text-xs text-slate-600 italic">Sin ambientes definidos</p>
        )}

        {/* Add new env */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newEnvName}
            onChange={e => setNewEnvName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addEnv()}
            placeholder="Nombre del nuevo ambiente (ej: staging)"
            className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={addEnv}
            disabled={!newEnvName.trim()}
            className="px-3 py-2 rounded-lg border border-dashed border-slate-700 hover:border-indigo-600 text-slate-500 hover:text-indigo-400 text-xs transition-colors disabled:opacity-40"
          >
            + Agregar
          </button>
        </div>

        {/* Save */}
        <button
          onClick={save}
          className={`w-full px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-colors ${
            saved ? 'bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {saved ? '✓ Guardado' : 'Guardar ambientes'}
        </button>

      </div>
    </div>
  )
}

import { useState } from 'react'
import { JsonView, allExpanded, collapseAllNested, defaultStyles } from 'react-json-view-lite'
import 'react-json-view-lite/dist/index.css'
import { CopyButton } from './CopyButton'

interface Props {
  raw: string          // raw JSON string from response
  maxHeight?: string
}

const darkStyles: typeof defaultStyles = {
  ...defaultStyles,
  container:      'bg-slate-950 p-3 text-xs font-mono leading-relaxed overflow-auto',
  label:          'text-sky-400 mr-1',
  nullValue:      'text-slate-500 italic',
  undefinedValue: 'text-slate-500 italic',
  numberValue:    'text-amber-300',
  stringValue:    'text-emerald-300',
  booleanValue:   'text-indigo-300',
  collapseIcon:   'cursor-pointer select-none text-slate-500 hover:text-slate-300 mr-1',
  expandIcon:     'cursor-pointer select-none text-slate-500 hover:text-slate-300 mr-1',
  collapsedContent: 'text-slate-600 italic',
  basicChildStyle: 'ml-4',
  punctuation:    'text-slate-500',
}

export function JsonViewer({ raw, maxHeight = '280px' }: Props) {
  const [mode, setMode] = useState<'tree' | 'raw'>('tree')
  const [expandMode, setExpandMode] = useState<'collapse' | 'expand'>('collapse')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let parsed: any = null
  let parseError = false
  try { parsed = JSON.parse(raw) }
  catch { parseError = true }

  if (parseError || parsed === null) {
    return (
      <pre className="p-3 text-xs font-mono text-slate-300 bg-slate-950 whitespace-pre-wrap break-words leading-relaxed" style={{ maxHeight, overflowY: 'auto' }}>
        {raw}
      </pre>
    )
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-slate-800 bg-slate-900/80">
        <div className="flex gap-0.5 p-0.5 bg-slate-800 rounded">
          <button onClick={() => setMode('tree')}
            className={`px-2 py-0.5 text-xs rounded transition-colors ${mode === 'tree' ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}>
            Tree
          </button>
          <button onClick={() => setMode('raw')}
            className={`px-2 py-0.5 text-xs rounded transition-colors ${mode === 'raw' ? 'bg-slate-700 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}>
            Raw
          </button>
        </div>
        {mode === 'tree' && (
          <button onClick={() => setExpandMode(m => m === 'collapse' ? 'expand' : 'collapse')}
            className="text-xs text-slate-600 hover:text-slate-400 transition-colors">
            {expandMode === 'collapse' ? 'Expandir todo' : 'Colapsar todo'}
          </button>
        )}
        <div className="ml-auto">
          <CopyButton text={raw} />
        </div>
      </div>

      {/* Content */}
      <div style={{ maxHeight, overflowY: 'auto' }}>
        {mode === 'tree' ? (
          <JsonView
            data={parsed}
            shouldExpandNode={expandMode === 'expand' ? allExpanded : collapseAllNested}
            style={darkStyles}
          />
        ) : (
          <pre className="p-3 text-xs font-mono text-slate-300 bg-slate-950 whitespace-pre-wrap break-words leading-relaxed">
            {JSON.stringify(parsed, null, 2)}
          </pre>
        )}
      </div>
    </div>
  )
}

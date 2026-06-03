import { useTabs } from '../../contexts/TabsContext'

const METHOD_COLOR: Record<string, string> = {
  GET: 'text-sky-400', POST: 'text-amber-400', PUT: 'text-indigo-400',
  PATCH: 'text-purple-400', DELETE: 'text-red-400',
}

export function TabBar() {
  const { tabs, activeId, setActive, closeTab, newEmptyTab } = useTabs()

  return (
    <div className="flex items-center border-b border-slate-800 bg-slate-900/60 overflow-x-auto shrink-0 scrollbar-thin">
      {tabs.map(tab => (
        <div
          key={tab.id}
          onClick={() => setActive(tab.id)}
          className={`flex items-center gap-1.5 px-3 py-2 min-w-0 max-w-[180px] shrink-0 cursor-pointer border-r border-slate-800 transition-colors group ${
            activeId === tab.id
              ? 'bg-slate-800 text-slate-200 border-b-2 border-b-indigo-500'
              : 'text-slate-500 hover:bg-slate-800/50 hover:text-slate-300'
          }`}
        >
          <span className={`text-xs font-mono font-semibold shrink-0 ${METHOD_COLOR[tab.method] ?? 'text-slate-400'}`}>
            {tab.method}
          </span>
          <span className="text-xs truncate flex-1">
            {tab.url ? tab.url.replace(/^https?:\/\/[^/]+/, '') || tab.name : tab.name}
          </span>
          {tab.isDirty && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" title="Sin guardar" />}
          <button
            onClick={e => { e.stopPropagation(); closeTab(tab.id) }}
            className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-slate-300 transition-all shrink-0 -mr-1 rounded"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
      ))}
      <button
        onClick={newEmptyTab}
        className="px-3 py-2 text-slate-600 hover:text-slate-300 hover:bg-slate-800/50 transition-colors shrink-0"
        title="Nueva pestaña"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/>
        </svg>
      </button>
    </div>
  )
}

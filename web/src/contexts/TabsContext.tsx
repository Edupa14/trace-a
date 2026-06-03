import React, { createContext, useCallback, useContext, useState } from 'react'
import type { Tab } from '../lib/types'

const SS_KEY = 'trace-a:tabs'
const SS_ACTIVE = 'trace-a:active-tab'

function newTab(overrides: Partial<Tab> = {}): Tab {
  return {
    id: `tab-${Date.now()}`,
    name: 'Nueva petición',
    method: 'GET',
    url: '',
    headers: [],
    body: '',
    isDirty: false,
    ...overrides,
  }
}

function loadTabs(): Tab[] {
  try {
    const saved = sessionStorage.getItem(SS_KEY)
    const tabs: Tab[] = saved ? JSON.parse(saved) : []
    return tabs.length > 0 ? tabs : [newTab()]
  } catch { return [newTab()] }
}

function loadActiveId(tabs: Tab[]): string {
  try {
    const id = sessionStorage.getItem(SS_ACTIVE)
    return (id && tabs.find(t => t.id === id)) ? id : tabs[0].id
  } catch { return tabs[0].id }
}

interface TabsCtx {
  tabs: Tab[]
  activeId: string
  activeTab: Tab | undefined
  openTab: (partial: Partial<Tab>) => void
  closeTab: (id: string) => void
  setActive: (id: string) => void
  updateActive: (patch: Partial<Tab>) => void
  newEmptyTab: () => void
}

const Context = createContext<TabsCtx | null>(null)

export function TabsProvider({ children }: { children: React.ReactNode }) {
  const [tabs, setTabsState] = useState<Tab[]>(loadTabs)
  const [activeId, setActiveIdState] = useState<string>(() => {
    const t = loadTabs()
    return loadActiveId(t)
  })

  const saveTabs = (t: Tab[]) => {
    setTabsState(t)
    try { sessionStorage.setItem(SS_KEY, JSON.stringify(t)) } catch {}
  }
  const saveActive = (id: string) => {
    setActiveIdState(id)
    try { sessionStorage.setItem(SS_ACTIVE, id) } catch {}
  }

  const openTab = useCallback((partial: Partial<Tab>) => {
    // If a tab for this collection item already exists, activate it
    if (partial.itemId) {
      const existing = tabs.find(t => t.itemId === partial.itemId && t.collectionId === partial.collectionId)
      if (existing) { saveActive(existing.id); return }
    }
    const tab = newTab(partial)
    const next = [...tabs, tab]
    saveTabs(next)
    saveActive(tab.id)
  }, [tabs])

  const closeTab = useCallback((id: string) => {
    const next = tabs.filter(t => t.id !== id)
    if (next.length === 0) {
      const blank = newTab()
      saveTabs([blank])
      saveActive(blank.id)
      return
    }
    saveTabs(next)
    if (activeId === id) saveActive(next[Math.max(0, next.findIndex(t => t.id === id) - 1)].id || next[0].id)
  }, [tabs, activeId])

  const setActive = useCallback((id: string) => saveActive(id), [])

  const updateActive = useCallback((patch: Partial<Tab>) => {
    const next = tabs.map(t =>
      t.id === activeId ? { ...t, ...patch, isDirty: true } : t
    )
    saveTabs(next)
  }, [tabs, activeId])

  const newEmptyTab = useCallback(() => {
    const tab = newTab()
    saveTabs([...tabs, tab])
    saveActive(tab.id)
  }, [tabs])

  return (
    <Context.Provider value={{
      tabs, activeId,
      activeTab: tabs.find(t => t.id === activeId),
      openTab, closeTab, setActive, updateActive, newEmptyTab,
    }}>
      {children}
    </Context.Provider>
  )
}

export function useTabs() {
  const ctx = useContext(Context)
  if (!ctx) throw new Error('useTabs must be used within TabsProvider')
  return ctx
}

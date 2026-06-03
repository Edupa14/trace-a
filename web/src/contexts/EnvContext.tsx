import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../lib/api'

const SS_ACTIVE_ENV = 'trace-a:active-env'

interface EnvCtx {
  envNames: string[]                            // available environment names
  activeEnv: string                             // currently selected
  vars: Record<string, string>                  // vars for the active env
  setActiveEnv: (name: string) => void
  substitute: (text: string) => string          // replace {{VAR}} with values
  reload: () => void
}

const Context = createContext<EnvCtx>({
  envNames: [], activeEnv: '', vars: {},
  setActiveEnv: () => {}, substitute: t => t, reload: () => {},
})

export function EnvProvider({ children }: { children: React.ReactNode }) {
  const [allEnvs, setAllEnvs] = useState<Record<string, Record<string, string>>>({})
  const [activeEnv, setActiveEnvState] = useState<string>(
    () => sessionStorage.getItem(SS_ACTIVE_ENV) ?? ''
  )

  const load = useCallback(async () => {
    try {
      const cfg = await api.config.get()
      const envs = cfg.envs ?? {}
      setAllEnvs(envs)
      // Auto-select first env if none selected yet
      setActiveEnvState(prev => {
        const keys = Object.keys(envs)
        if (prev && envs[prev]) return prev
        const first = keys[0] ?? ''
        if (first) sessionStorage.setItem(SS_ACTIVE_ENV, first)
        return first
      })
    } catch { /* offline */ }
  }, [])

  useEffect(() => { load() }, [load])

  const setActiveEnv = useCallback((name: string) => {
    setActiveEnvState(name)
    sessionStorage.setItem(SS_ACTIVE_ENV, name)
  }, [])

  const vars = allEnvs[activeEnv] ?? {}

  const substitute = useCallback((text: string) => {
    if (!text) return text
    return text.replace(/\{\{([\w.]+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`)
  }, [vars])

  return (
    <Context.Provider value={{
      envNames: Object.keys(allEnvs),
      activeEnv, vars, setActiveEnv, substitute, reload: load,
    }}>
      {children}
    </Context.Provider>
  )
}

export function useEnv() {
  return useContext(Context)
}

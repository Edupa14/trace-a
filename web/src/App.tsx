import { NavLink, Navigate, Route, Routes, useOutletContext } from 'react-router-dom'
import { TracesPage } from './pages/TracesPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { LogsPanel } from './components/projects/LogsPanel'
import { HttpClient } from './components/projects/HttpClient'
import { EnvsPanel } from './components/projects/EnvsPanel'

type ProjectsCtx = {
  selectedProject: string | null
  setSelectedProject: (n: string | null) => void
  isRunning: (name: string) => boolean
}

function LogsOutlet() {
  const { selectedProject, isRunning } = useOutletContext<ProjectsCtx>()
  return <LogsPanel projectName={selectedProject} isRunning={!!selectedProject && isRunning(selectedProject)} />
}

export default function App() {
  return (
    <div className="bg-slate-950 text-slate-200 h-screen flex flex-col overflow-hidden text-sm">
      {/* Nav */}
      <header className="flex items-center gap-0 px-4 bg-slate-900 border-b border-slate-800 shrink-0">
        <span className="font-bold text-indigo-400 tracking-tight mr-4 py-2 text-base">trace-a</span>
        <NavLink to="/traces"
          className={({ isActive }) => `px-4 py-2 text-xs font-medium transition-colors ${isActive ? 'border-b-2 border-indigo-500 text-slate-100' : 'text-slate-500 hover:text-slate-300'}`}>
          Trazas
        </NavLink>
        <NavLink to="/projects"
          className={({ isActive }) => `px-4 py-2 text-xs font-medium transition-colors ${isActive ? 'border-b-2 border-indigo-500 text-slate-100' : 'text-slate-500 hover:text-slate-300'}`}>
          Proyectos
        </NavLink>
      </header>

      <Routes>
        <Route path="/" element={<Navigate to="/traces" replace />} />
        <Route path="/traces" element={<TracesPage />} />
        <Route path="/projects" element={<ProjectsPage />}>
          <Route index element={<Navigate to="logs" replace />} />
          <Route path="logs" element={<LogsOutlet />} />
          <Route path="http" element={<HttpClient />} />
          <Route path="history" element={<HttpClient />} />
          <Route path="envs" element={<EnvsPanel />} />
        </Route>
        <Route path="*" element={<Navigate to="/traces" replace />} />
      </Routes>
    </div>
  )
}

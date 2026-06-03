import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { TabsProvider } from './contexts/TabsContext.tsx'
import { EnvProvider } from './contexts/EnvContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <EnvProvider>
        <TabsProvider>
          <App />
        </TabsProvider>
      </EnvProvider>
    </BrowserRouter>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/public-sans'
import 'leaflet/dist/leaflet.css'
import './index.css'
import { AuthProvider } from './auth/AuthProvider'
import { Root } from './Root'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
)

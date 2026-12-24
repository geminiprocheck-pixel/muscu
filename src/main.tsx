import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Secours } from './Secours'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Secours>
      <App />
    </Secours>
  </StrictMode>,
)

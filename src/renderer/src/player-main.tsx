import '@fontsource-variable/cairo/wght.css'
import './assets/main.css'
import './assets/player.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PlayerApp } from './player/PlayerApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlayerApp />
  </StrictMode>,
)

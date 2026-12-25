import '@fontsource-variable/cairo/wght.css'
import './assets/main.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ReaderApp } from './reader/ReaderApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ReaderApp />
  </StrictMode>,
)

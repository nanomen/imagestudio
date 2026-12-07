import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/instrument-serif/latin-400.css'
import './app/style.css'
import App from './app/App'
createRoot(document.getElementById('root')!).render(<App />)

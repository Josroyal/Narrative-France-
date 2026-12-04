import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The pitch deck is a static page in public/deck/. Without this, the SPA fallback
// answers /deck/ with the app; static hosts already serve /deck/index.html there.
const deck: Connect.NextHandleFunction = (req, res, next) => {
  const [path, query = ''] = (req.url ?? '').split('?')
  const q = query ? '?' + query : ''
  if (path === '/deck') {
    res.statusCode = 301
    res.setHeader('Location', '/deck/' + q)
    return res.end()
  }
  if (path === '/deck/') req.url = '/deck/index.html' + q
  next()
}
const deckRoute = (): Plugin => ({
  name: 'deck-route',
  configureServer: (s) => { s.middlewares.use(deck) },
  configurePreviewServer: (s) => { s.middlewares.use(deck) },
})

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE ?? (command === 'build' ? './' : '/'),
  plugins: [deckRoute(), react(), tailwindcss()],
}))

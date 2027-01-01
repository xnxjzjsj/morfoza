import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Strona wymienia też pliki wczytywane dopiero po zalogowaniu, żeby sw.js zapisał na telefonie komplet i aplikacja działała bez internetu
const parts = {
  name: 'czesci',
  transformIndexHtml: { order: 'post', handler: (html, { bundle }) => Object.values(bundle || {}).filter((f) => f.type === 'chunk' && !html.includes(`/${f.fileName}"`)).map((f) => ({ tag: 'meta', attrs: { name: 'part', 'data-href': `/${f.fileName}` }, injectTo: 'head' })) },
}
export default defineConfig({
  plugins: [react(), parts],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  server: { proxy: { '/api': 'http://localhost:3000' } },
})

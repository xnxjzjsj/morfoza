// npm run build:preview → dist-preview/index.html, jeden samodzielny plik
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const here = (f) => resolve(import.meta.dirname, f)
const icon = 'data:image/svg+xml;base64,' + readFileSync(here('../public/icon.svg')).toString('base64')
const single = {
  name: 'single', enforce: 'post',
  transform: { order: 'pre', handler: (code, id) => /\/src\/.*\.jsx$/.test(id) ? code.replaceAll('"/icon.svg"', `"${icon}"`) : null },
  generateBundle(_, b) {
    const html = b['index.html']
    for (const [name, f] of Object.entries(b)) {
      if (f.type === 'chunk') html.source = html.source.replace(/<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${f.code.replace(/__VITE_PRELOAD__\w*/g, 'void 0').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3C!--')}</script>\n</body>`)
      else if (name.endsWith('.css')) html.source = html.source.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`)
      if (name !== 'index.html') delete b[name]
    }
  },
}
const node = here('shims/node.js')
export default defineConfig({
  root: import.meta.dirname, publicDir: false, plugins: [react(), single],
  define: { 'process.env.ALLOW_DEMO': '"1"', 'process.env.NODE_ENV': '"production"', 'process.env': '({})', 'import.meta.dirname': '""', 'import.meta.env.VITE_PREVIEW': 'true' },
  resolve: { alias: [
    { find: /^node:sqlite$/, replacement: here('shims/sqlite.js') }, { find: /^node:(crypto|util|fs|path)$/, replacement: node },
    { find: /^express$/, replacement: here('shims/express.js') }, { find: /^react-router-dom$/, replacement: here('shims/router.js') },
  ] },
  build: { outDir: '../dist-preview', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 1e8, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
})

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { configDefaults, defineConfig } from 'vitest/config'
import { compile } from './src/features/class-planner/library/compile'

// Keep raw QDB objects and the full graph out of the browser bundle.
const source = fileURLToPath(new URL('./src/shared/game/game-data.json', import.meta.url))
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '**/.local-data/**'] },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id === '\0virtual:planner-library') return 'planner-library'
        },
      },
    },
  },
  plugins: [svelte(), {
    name: 'planner-library',
    resolveId(id) {
      if (id === 'virtual:planner-library') return '\0' + id
    },
    load(id) {
      if (id !== '\0virtual:planner-library') return
      this.addWatchFile(source)
      const library = compile(JSON.parse(readFileSync(source, 'utf8')))
      const json = JSON.stringify(library, (key, value) => key === 'style' ? undefined : value)
      return 'export default ' + json
    },
  }],
})

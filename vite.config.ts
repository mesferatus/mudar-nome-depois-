/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// lista de todos os arquivos do app para o modo offline (o service worker baixa tudo na instalação)
const precache = (): Plugin => ({
  name: 'kairotec-precache', apply: 'build',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter(f => !/\.map$/.test(f) && !/tesseract|worker-.*\.wasm/i.test(f))
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify({ v: Date.now(), files }) })
  },
})

// https://vite.dev/config/
// Na publicação pelo GitHub Pages o app fica em /<nome-do-repo>/
export default defineConfig({
  base: process.env.PAGES_BASE ?? '/',
  test: { include: ["src/**/*.test.ts"] },
  plugins: [react(), precache()],
})

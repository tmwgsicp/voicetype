/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 */

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'

// Nuxt UI 用在普通 Vite 应用里（与 Clearing 同一套写法）；颜色由 styles/main.css 映射到我们自己的 token。
// Nuxt UI in a plain Vite app (same setup as Clearing); colours are mapped to our own tokens in styles/main.css.
export default defineConfig({
  plugins: [
    vue(),
    ui({
      router: false,
      colorMode: false,
      ui: { colors: { primary: 'blue', neutral: 'neutral' } },
      autoImport: { dts: 'src/auto-imports.d.ts' },
      components: { dts: 'src/components.d.ts' },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        main: './index.html',
        floating: './floating.html',
        'edit-menu': './edit-menu.html',
        reply: './reply.html',
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
})

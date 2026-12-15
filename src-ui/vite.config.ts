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
      ui: {
        colors: { primary: 'blue', neutral: 'neutral' },
        // 全局圆角较大，复选框会变成圆形；单独收小 / keep checkboxes square despite the larger global radius
        checkbox: { slots: { base: 'rounded-[4px]' } },
      },
      // 把页面里用到的图标全部打进包，客户端离线也能显示，不去网上取
      // Bundle every icon the pages use so the app never fetches icons online.
      icon: { clientBundle: { scan: true } },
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

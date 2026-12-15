/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 */

import { createApp } from 'vue'
import ui from '@nuxt/ui/vue-plugin'
import './styles/main.css'
import App from './App.vue'

// 跟随系统深/浅色：Nuxt UI 组件靠 html.dark 类切换（我们自己的 token 靠 @media 自动切）
const mq = window.matchMedia('(prefers-color-scheme: dark)')
const applyTheme = (dark: boolean) => document.documentElement.classList.toggle('dark', dark)
applyTheme(mq.matches)
mq.addEventListener('change', (e) => applyTheme(e.matches))

createApp(App).use(ui).mount('#app')

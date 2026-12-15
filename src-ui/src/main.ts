/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 */

import { createApp } from 'vue'
import ui from '@nuxt/ui/vue-plugin'
import './styles/main.css'
import App from './App.vue'

import { initTheme } from './utils/theme'

// Nuxt UI 组件和我们的 token 都靠 html.dark 切深色 / both Nuxt UI and our tokens key off html.dark
initTheme()

createApp(App).use(ui).mount('#app')

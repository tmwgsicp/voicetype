<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <UApp :toaster="{ position: 'top-right', progress: false, duration: 3000 }">
    <div class="app-root">
      <OnboardingGuide />
      <MainLayout />
    </div>
  </UApp>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { initApi } from './composables/useApi'
import { useWebSocket } from './composables/useWebSocket'
import { useFeedback } from './composables/useFeedback'
import MainLayout from './views/MainLayout.vue'
import OnboardingGuide from './components/OnboardingGuide.vue'

const ws = useWebSocket()
const { notify } = useFeedback()

// 录音开始/结束由悬浮窗显示，主窗口只提示出错 / the floating widget shows recording state; the main window only reports errors
ws.on('error', (data: any) => notify.error('出错了', data.message || '操作失败，请重试'))

onMounted(async () => {
  await initApi()
  ws.connect()
})
</script>

<style>
.app-root { height: 100%; }
</style>

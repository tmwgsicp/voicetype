<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <UApp :toaster="{ position: 'top-right', progress: false, duration: 3000 }">
    <div class="app-root">
      <OnboardingGuide />
      <SettingsView />
    </div>
  </UApp>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { initApi } from './composables/useApi'
import { useWebSocket } from './composables/useWebSocket'
import { useFeedback } from './composables/useFeedback'
import SettingsView from './views/SettingsView.vue'
import OnboardingGuide from './components/OnboardingGuide.vue'

const ws = useWebSocket()
const { notify } = useFeedback()

ws.on('recording', (data: any) => {
  if (data.active) notify.success('开始录音', '请说话，停顿 1 秒自动识别')
  else notify.info('录音停止', '按 F9 或点击悬浮窗继续')
})
ws.on('error', (data: any) => notify.error('出错了', data.message || '操作失败，请重试'))
ws.on('asr_connected', (data: any) => {
  if (data.connected) notify.success('ASR 已连接', '语音识别准备就绪')
})

onMounted(async () => {
  await initApi()
  ws.connect()
})
</script>

<style>
.app-root { height: 100%; }
</style>

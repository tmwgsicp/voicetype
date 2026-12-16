<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  主窗口骨架：照 Typeless / Wispr——侧栏只放日常要去的几页，设置收进左下角弹窗。
  Main window shell, modelled on Typeless and Wispr: the sidebar holds only the pages used
  day to day; settings live in a dialog opened from the bottom-left.
-->
<template>
  <div class="shell">
    <aside class="side">
      <div class="brand">
        <span class="brand-mark"><UIcon name="i-lucide-audio-lines" class="size-4" /></span>
        VoiceType
      </div>

      <nav class="nav">
        <button v-for="p in pages" :key="p.id" :class="['nav-item', { active: page === p.id }]" @click="page = p.id">
          <UIcon :name="p.icon" class="size-[18px]" />{{ p.label }}
        </button>
      </nav>

      <div class="side-foot">
        <button class="nav-item" @click="openSettings()">
          <UIcon name="i-lucide-settings" class="size-[18px]" />设置
        </button>
        <button class="nav-item" @click="openHelp">
          <UIcon name="i-lucide-circle-help" class="size-[18px]" />帮助
          <UIcon name="i-lucide-arrow-up-right" class="size-3.5 ml-auto opacity-50" />
        </button>
      </div>
    </aside>

    <main class="main">
      <HomeView v-if="page === 'home'" @settings="openSettings" />
      <RuleManager v-else-if="page === 'dictionary'" />
      <SceneManager v-else-if="page === 'scenes'" />
      <TextActionManager v-else-if="page === 'actions'" />
    </main>

    <SettingsDialog v-model:open="settingsOpen" :initial-section="settingsSection" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import HomeView from './HomeView.vue'
import RuleManager from '../components/RuleManager.vue'
import SceneManager from '../components/SceneManager.vue'
import TextActionManager from '../components/TextActionManager.vue'
import SettingsDialog from '../components/SettingsDialog.vue'

const pages = [
  { id: 'home', label: '首页', icon: 'i-lucide-house' },
  { id: 'dictionary', label: '词典', icon: 'i-lucide-book-a' },
  { id: 'scenes', label: '场景', icon: 'i-lucide-layout-grid' },
  { id: 'actions', label: '文本动作', icon: 'i-lucide-wand-sparkles' },
]
const page = ref('home')

const settingsOpen = ref(false)
const settingsSection = ref<string | undefined>()
function openSettings(section?: string) {
  settingsSection.value = section
  settingsOpen.value = true
}

// 新手引导在 App 层，用窗口事件请求打开设置 / the onboarding lives in App and asks for settings by a window event
window.addEventListener('vt-open-settings', (e) => openSettings((e as CustomEvent<string>).detail))

async function openHelp() {
  const url = 'https://github.com/tmwgsicp/voicetype#readme'
  try {
    const { open } = await import('@tauri-apps/plugin-shell')
    await open(url)
  } catch {
    window.open(url, '_blank')
  }
}

// 演示截图用：?page=xx&settings=yy 直接打开对应页面 / screenshot hook: open a page or settings section from the URL
const q = new URLSearchParams(location.search)
if (q.get('page')) page.value = q.get('page')!
if (q.get('settings')) openSettings(q.get('settings')!)
</script>

<style scoped>
.shell { display: flex; height: 100vh; background: var(--bg-content); }
.side {
  width: 200px; flex-shrink: 0; display: flex; flex-direction: column; padding: 18px 10px 14px;
  background: var(--bg-content);
}
.brand { display: flex; align-items: center; gap: 8px; padding: 0 10px 18px; font-size: 15px; font-weight: 700; color: var(--label); }
.brand-mark {
  width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center;
  background: var(--accent); color: #fff;
}
.nav { display: flex; flex-direction: column; gap: 2px; }
.nav-item {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border-radius: 8px;
  font-size: 14px; color: var(--label-secondary); text-align: left; transition: background 120ms, color 120ms;
}
.nav-item:hover { background: var(--bg-fill); color: var(--label); }
.nav-item.active { background: var(--accent); color: #fff; font-weight: 500; }
.nav-item.active :deep(svg) { color: #fff; }
.side-foot { margin-top: auto; display: flex; flex-direction: column; gap: 2px; }
.main {
  flex: 1; min-width: 0; overflow-y: auto; padding: 36px 40px 48px;
  background: var(--bg-card); border-left: 1px solid var(--separator); border-radius: 14px 0 0 0;
  margin-top: 8px;
}
</style>

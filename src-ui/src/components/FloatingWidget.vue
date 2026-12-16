<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  悬浮条：保留旧版的样子——一直可见的深色胶囊、左侧音量条、右侧状态或实时文字，
  待机青 / 加载蓝 / 录音红 / 转写紫，录音和转写带辉光。另外从成熟产品借了几处：
  录音时右侧有停止键（Wispr Flow），转写时是跳动的点（Wispr Flow），长句左端渐隐只露最新的字（Superwhisper），
  快捷键从配置读而不是写死 F9。右键菜单（状态、打开主窗口、退出）改用系统原生菜单，不再受 52px 窗口高度限制。
  The floating bar keeps the old look: an always-visible dark capsule, level bars on the left, state or
  live caption on the right, in the old four state colours with a glow. Borrowed: a stop button and
  transcribing dots (Wispr Flow), a caption that fades at its left end (Superwhisper), and the real hotkey.
  The right-click menu (state, open main window, quit) is a native menu, so the 52px window no longer clips it.
-->
<template>
  <div class="fw-root" @contextmenu.prevent="showMenu">
    <div :class="['capsule', state]" title="点一下开始或结束听写，右键看更多" @mousedown.left="onMouseDown">
      <div v-if="state === 'processing'" class="dots"><i /><i /><i /></div>
      <div v-else class="bars">
        <span v-for="(h, i) in barHeights" :key="i" :style="{ height: h + '%' }" />
      </div>
      <span class="label"><span>{{ labelText }}</span></span>
      <span v-if="state === 'recording'" class="stop" aria-label="结束听写"><i /></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { Menu } from '@tauri-apps/api/menu'
import { exit } from '@tauri-apps/plugin-process'
import { hotkeyParts } from '../composables/useSettings'

type State = 'loading' | 'standby' | 'recording' | 'processing'

// 悬浮窗是在后端就绪后才显示的，会错过一次性的 ready 事件，因此默认就用待机态，
// 避免卡在"加载中"。真正开始录音时由事件切到 recording。
const state = ref<State>('standby')
const captionText = ref('')
let captionClearTimer: number | null = null

// 快捷键从配置读，改了快捷键这里跟着变 / the shortcut comes from config so a changed hotkey shows here
const keys = ref<string[]>(['F9'])

const labelText = computed(() => {
  if (state.value === 'recording') return captionText.value || '正在聆听…'
  if (state.value === 'processing') return captionText.value || '转写中…'
  if (state.value === 'loading') return '加载中…'
  return `待机 · ${keys.value.join('+')}`
})

// 真实音量（后端广播 audio_level）
let audioLevel = 0
let audioLevelSmoothed = 0
let pollTimer: number | null = null

const BAR_COUNT = 5
const barHeights = ref<number[]>(Array(BAR_COUNT).fill(20))
const barWeight = [0.6, 0.85, 1, 0.85, 0.6]
let tick = 0
let rafId = 0

function animate() {
  audioLevelSmoothed += (audioLevel - audioLevelSmoothed) * 0.35
  audioLevel *= 0.9
  tick++
  const next = new Array(BAR_COUNT)
  for (let i = 0; i < BAR_COUNT; i++) {
    let target: number
    if (state.value === 'recording') {
      // 录音时始终有基础起伏，再叠加真实音量 / always moving while recording, plus the real level
      const base = 22 + 16 * Math.sin(tick * 0.32 + i * 1.1)
      target = Math.min(100, Math.max(14, base + audioLevelSmoothed * 120 * barWeight[i]))
    } else if (state.value === 'loading') {
      target = 25 + 30 * (0.5 + 0.5 * Math.sin(tick * 0.12 + i * 0.6))
    } else {
      target = 18 + 6 * Math.sin(tick * 0.05 + i * 0.5)
    }
    next[i] = barHeights.value[i] + (target - barHeights.value[i]) * 0.45
  }
  barHeights.value = next
  rafId = requestAnimationFrame(animate)
}

function onMouseDown(e: MouseEvent) {
  let dragging = false
  const sx = e.screenX, sy = e.screenY
  const win = getCurrentWindow()
  const onMove = (ev: MouseEvent) => {
    if (!dragging && (Math.abs(ev.screenX - sx) > 5 || Math.abs(ev.screenY - sy) > 5)) {
      dragging = true
      win.startDragging().catch(() => {})
    }
  }
  const onUp = () => {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    if (!dragging) onToggle()
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

async function onToggle() {
  try { await invoke('toggle_recording') } catch {}
}
function openMain() {
  invoke('show_main_window').catch(() => {})
}
const stateNames: Record<State, string> = { loading: '加载中', standby: '待机', recording: '正在听写', processing: '正在整理' }
async function showMenu() {
  try {
    const menu = await Menu.new({
      items: [
        { id: 'state', text: `状态：${stateNames[state.value]}`, enabled: false },
        { item: 'Separator' },
        { id: 'open', text: '打开 VoiceType', action: openMain },
        { id: 'quit', text: '退出', action: () => { exit(0).catch(() => {}) } },
      ],
    })
    await menu.popup()
  } catch {
    openMain()
  }
}

function setCaption(text: string) {
  const t = (text || '').trim()
  if (!t) return
  captionText.value = t
  if (captionClearTimer) { clearTimeout(captionClearTimer); captionClearTimer = null }
}
function scheduleCaptionClear(delay = 2500) {
  if (captionClearTimer) clearTimeout(captionClearTimer)
  captionClearTimer = window.setTimeout(() => { captionText.value = '' }, delay)
}

onMounted(async () => {
  rafId = requestAnimationFrame(animate)

  await listen<any>('backend-event', (event) => {
    const data = event.payload || {}
    switch (data.type) {
      case 'recording':
        if (data.active) {
          state.value = 'recording'
          captionText.value = ''
          if (captionClearTimer) { clearTimeout(captionClearTimer); captionClearTimer = null }
        } else {
          // 说过话就显示"转写中"，等整理完的 final_complete 再回待机；最多等 8 秒。绝不回到"加载中"。
          // Show dots until final_complete if anything was said; give up after 8s. Never back to loading.
          state.value = captionText.value ? 'processing' : 'standby'
          if (state.value === 'processing') {
            setTimeout(() => { if (state.value === 'processing') state.value = 'standby' }, 8000)
          }
        }
        break
      case 'audio_level':
        audioLevel = Math.max(audioLevel, data.level || 0)
        break
      case 'asr_partial':
        if (data.text) { setCaption(data.text); if (state.value === 'standby') state.value = 'recording' }
        break
      case 'raw_text':
        if (data.text) setCaption(data.text)
        break
      case 'final_complete':
        if (state.value === 'processing') state.value = 'standby'
        scheduleCaptionClear()  // 整理好的文字停留 2.5 秒再消失 / the final text stays 2.5s
        break
    }
  })

  await listen<Record<string, any>>('config-saved', (event) => {
    const hk = event.payload?.hotkey
    if (hk) keys.value = hotkeyParts(hk)
  })

  await listen<any>('backend-status', (event) => {
    const d = event.payload
    if (d && d.ready && state.value === 'loading') state.value = 'standby'
  })

  // 兜底轮询：即使 Tauri 事件丢失，也能保证录音状态正确切换（波形/颜色随之变化）
  try {
    const port = await invoke<number>('get_port')
    const base = `http://127.0.0.1:${port}`
    fetch(`${base}/api/config`).then(r => r.json()).then(c => { if (c.hotkey) keys.value = hotkeyParts(c.hotkey) }).catch(() => {})
    pollTimer = window.setInterval(async () => {
      try {
        const s = await (await fetch(`${base}/api/status`)).json()
        if (s.is_recording && state.value !== 'recording') {
          state.value = 'recording'
        } else if (!s.is_recording && state.value === 'recording') {
          state.value = 'standby'
          scheduleCaptionClear(600)
        }
      } catch {}
    }, 500)
  } catch {}
})

onUnmounted(() => {
  cancelAnimationFrame(rafId)
  if (captionClearTimer) clearTimeout(captionClearTimer)
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style>
html, body { margin: 0; padding: 0; overflow: hidden; background: transparent; }
</style>

<style scoped>
.fw-root {
  width: 100vw; height: 100vh;
  display: flex; align-items: center; justify-content: center;
  user-select: none;
  font-family: -apple-system, 'Segoe UI', 'Microsoft YaHei', sans-serif;
}

.capsule {
  display: flex; align-items: center; gap: 10px;
  width: calc(100vw - 12px); height: 42px;
  padding: 0 14px; box-sizing: border-box;
  background: #1f2229;
  border-radius: 21px;
  cursor: pointer;
  transition: box-shadow .2s;
}
/* 录音/转写时才有彩色辉光 / a coloured glow only while recording or transcribing */
.capsule.recording { box-shadow: 0 0 14px rgba(255, 77, 79, 0.5); padding-right: 5px; }
.capsule.processing { box-shadow: 0 0 14px rgba(146, 84, 222, 0.45); }

.bars { display: flex; align-items: center; gap: 3px; height: 22px; flex-shrink: 0; }
.bars span { width: 3px; min-height: 3px; border-radius: 2px; background: #8c8c8c; transition: height .08s linear; }
.capsule.recording .bars span { background: #ff4d4f; }
.capsule.standby .bars span { background: #13c2c2; }
.capsule.loading .bars span { background: #1890ff; }

.dots { display: flex; align-items: center; gap: 4px; height: 22px; width: 27px; flex-shrink: 0; }
.dots i { width: 5px; height: 5px; border-radius: 50%; background: #9254de; animation: blink 1s infinite ease-in-out; }
.dots i:nth-child(2) { animation-delay: .15s; }
.dots i:nth-child(3) { animation-delay: .3s; }
@keyframes blink { 0%, 80%, 100% { opacity: .3; } 40% { opacity: 1; } }

/* 长句只露最新的部分，左端渐隐 / long text shows its latest words, fading at the left */
.label {
  flex: 1; min-width: 0; overflow: hidden; display: flex; justify-content: flex-end;
  -webkit-mask-image: linear-gradient(to right, transparent, #000 24px);
  mask-image: linear-gradient(to right, transparent, #000 24px);
}
.label span { white-space: nowrap; color: #f0f0f0; font-size: 13px; }
.capsule.processing .label span { color: rgba(240, 240, 240, 0.65); }

.stop {
  width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0;
  background: rgba(255, 255, 255, 0.1);
  display: flex; align-items: center; justify-content: center;
}
.stop i { width: 10px; height: 10px; border-radius: 2px; background: #ff4d4f; }
.capsule.recording:hover .stop { background: rgba(255, 255, 255, 0.2); }
</style>

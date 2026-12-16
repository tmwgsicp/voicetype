<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  首页：照 Wispr Flow 首页——一句话告诉你怎么开始（快捷键键帽），右侧一张数字卡，
  下面是按天分组的听写记录（原"概览 / 统计 / 历史"三页合一）。
  Home, modelled on Wispr Flow's: one line on how to start with keycaps, a numbers card,
  then dictations grouped by day. Replaces the old overview, stats and history pages.
-->
<template>
  <div class="vt-page home">
    <div class="vt-page-head">
      <h1 class="vt-title greet">
        按 <span v-for="(p, i) in hotkeyParts(config.hotkey)" :key="i" class="key">{{ p }}</span> 开始说话
      </h1>
      <span :class="['state', stateClass]"><span class="dot" />{{ stateText }}</span>
    </div>

    <!-- 仅 macOS：缺辅助功能权限时快捷键和粘贴都无效 / macOS only: without Accessibility, hotkeys and paste do nothing -->
    <UAlert
      v-if="axMissing"
      color="warning"
      variant="subtle"
      icon="i-lucide-shield-alert"
      title="快捷键还用不了：需要允许 VoiceType 使用辅助功能"
      description="在系统设置里打开 VoiceType 的开关，然后退出并重新打开 VoiceType。"
      :actions="[{ label: '打开系统设置', color: 'primary', onClick: openAxSettings }]"
      class="ax-alert"
    />

    <div class="top">
      <div class="tip">
        <div class="tip-title">在任何能打字的地方都能用</div>
        <p class="tip-desc">
          光标放进输入框，按快捷键说话，再按一次结束，整理好的文字会直接打进去。
          <template v-if="config.sherpa_kws_enabled">也可以直接说唤醒词「{{ config.sherpa_keywords[0] }}」。</template>
        </p>
        <div class="tip-actions">
          <UButton color="primary" :icon="recording ? 'i-lucide-square' : 'i-lucide-mic'" @click="toggle">
            {{ recording ? '结束听写' : '现在试一下' }}
          </UButton>
          <UButton color="neutral" variant="ghost" @click="$emit('settings', 'shortcuts')">改快捷键</UButton>
        </div>
      </div>

      <div class="numbers">
        <div class="num"><b>{{ fmt(summary.total_chars) }}</b><span>字，累计听写</span></div>
        <div class="num saved"><b>{{ typingSaved }}</b><span>省下的打字时间</span></div>
        <div class="num"><b>{{ summary.streak_days || 0 }}</b><span>天连续使用</span></div>
        <div class="week">
          <div class="week-bars">
            <span v-for="d in week" :key="d.day" :title="`${d.day}：${d.chars} 字`" :style="{ height: barHeight(d.chars) }" :class="{ today: d.day === todayKey }" />
          </div>
          <div class="week-foot">
            <span class="vt-meta">近 7 天 · 今天 {{ fmt(summary.today_chars) }} 字</span>
            <button class="all-stats" @click="statsOpen = true">全部统计<UIcon name="i-lucide-chevron-right" class="size-3.5" /></button>
          </div>
        </div>
      </div>
    </div>

    <div class="list-head">
      <UInput v-model="query" icon="i-lucide-search" placeholder="搜索听写记录" class="w-64" size="sm" />
      <UDropdownMenu :items="moreItems">
        <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="更多" />
      </UDropdownMenu>
    </div>

    <div v-if="loading && !items.length" class="vt-empty">正在读取…</div>
    <div v-else-if="!items.length" class="vt-list">
      <div class="vt-empty">
        <UIcon :name="query ? 'i-lucide-search-x' : 'i-lucide-audio-lines'" class="vt-empty-icon" />
        <template v-if="query">没找到含「{{ query }}」的记录。<UButton color="primary" variant="link" size="sm" @click="query = ''">清除搜索</UButton></template>
        <template v-else>还没有听写记录。按 <span class="vt-kbd">{{ hotkeyParts(config.hotkey).join(' + ') }}</span> 说一句试试。</template>
      </div>
    </div>

    <template v-for="g in groups" :key="g.label">
      <div class="vt-section-head">{{ g.label }}</div>
      <div class="vt-list">
        <div v-for="it in g.items" :key="it.id" class="vt-row entry">
          <div class="when">{{ clock(it.ts) }}</div>
          <div class="vt-row-main">
            <div class="text">{{ it.text }}</div>
            <div v-if="it.app || it.scene" class="vt-meta src">
              <span v-if="it.app">{{ it.app }}</span><span v-if="it.app && it.scene"> · </span><span v-if="it.scene">{{ sceneName(it.scene) }}</span>
            </div>
          </div>
          <div class="acts">
            <UButton color="neutral" variant="ghost" size="sm" :icon="copiedId === it.id ? 'i-lucide-check' : 'i-lucide-copy'" :aria-label="'复制'" @click="copy(it)" />
            <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-trash-2" aria-label="删除" @click="remove(it)" />
          </div>
        </div>
      </div>
    </template>

    <div v-if="hasMore" class="more">
      <UButton color="neutral" variant="ghost" :loading="loading" @click="loadMore">显示更早的</UButton>
    </div>

    <StatsDialog v-model:open="statsOpen" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useApi } from '../composables/useApi'
import { useFeedback } from '../composables/useFeedback'
import { useSettings, hotkeyParts } from '../composables/useSettings'
import StatsDialog from '../components/StatsDialog.vue'

defineEmits<{ settings: [section: string] }>()

interface HistoryItem { id: number; ts: number; time: string; text: string; scene: string | null; app: string | null; chars: number }

const PAGE = 50
const api = useApi()
const { notify, confirm } = useFeedback()
const { config, load: loadConfig } = useSettings()

const summary = reactive<any>({ total_chars: 0, today_chars: 0, streak_days: 0, est_typing_minutes: 0 })
const daily = ref<Array<{ day: string; chars: number }>>([])
const items = ref<HistoryItem[]>([])
const hasMore = ref(false)
const loading = ref(true)
const query = ref('')
const copiedId = ref<number | null>(null)
const statsOpen = ref(false)
const recording = ref(false)
const ready = ref<boolean | null>(null)
const axMissing = ref(false)
let poll: number | null = null
let searchTimer: number | null = null

const stateText = computed(() => recording.value ? '正在听' : ready.value === false ? '正在启动' : ready.value ? '就绪' : '连接中')
const stateClass = computed(() => recording.value ? 'rec' : ready.value ? 'ok' : 'wait')

const typingSaved = computed(() => {
  const m = summary.est_typing_minutes || 0
  if (m <= 0) return '0 分'
  if (m < 1) return '<1 分'
  if (m < 60) return `${Math.round(m)} 分`
  return `${Math.floor(m / 60)} 时 ${Math.round(m % 60)} 分`
})

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const todayKey = dayKey(new Date())
// 近 7 天，没数据的天补 0 / last 7 days, missing days filled with 0
const week = computed(() => {
  const map = new Map(daily.value.map(d => [d.day, d.chars]))
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i))
    const k = dayKey(d)
    return { day: k, chars: map.get(k) || 0 }
  })
})
const weekMax = computed(() => Math.max(1, ...week.value.map(d => d.chars)))
function barHeight(c: number) { return `${Math.max(6, Math.round((c / weekMax.value) * 100))}%` }

const groups = computed(() => {
  const out: { label: string; items: HistoryItem[] }[] = []
  const y = new Date(); y.setDate(y.getDate() - 1)
  const yKey = dayKey(y)
  for (const it of items.value) {
    const d = new Date(it.ts * 1000)
    const k = dayKey(d)
    const label = k === todayKey ? '今天' : k === yKey ? '昨天' : `${d.getMonth() + 1} 月 ${d.getDate()} 日`
    const last = out[out.length - 1]
    if (last && last.label === label) last.items.push(it)
    else out.push({ label, items: [it] })
  }
  return out
})

const SCENE_NAMES: Record<string, string> = {
  general: '通用', terminal: '终端', code: '编程', chat: '聊天',
  email: '邮件', document: '文档', doc: '文档', browser: '浏览器', translate_to_en: '中译英',
}
function sceneName(s: string) { return SCENE_NAMES[s] || s }
function clock(ts: number) {
  const d = new Date(ts * 1000)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function fmt(n: number) { return (n ?? 0).toLocaleString('en-US') }

async function loadStats() {
  try {
    const [s, d] = await Promise.all([api.getStatsSummary(), api.getStatsDaily(7)])
    Object.assign(summary, s)
    daily.value = d.days || []
  } catch {}
}

async function loadHistory(reset = true) {
  loading.value = true
  try {
    const offset = reset ? 0 : items.value.length
    const res = await api.getHistory(PAGE, offset, query.value.trim())
    const got: HistoryItem[] = res.items || []
    items.value = reset ? got : [...items.value, ...got]
    hasMore.value = got.length === PAGE
  } catch {
    if (reset) notify.error('听写记录没读出来，稍后再试')
  } finally {
    loading.value = false
  }
}
function loadMore() { loadHistory(false) }
// 直接盯住输入框的值；原来挂在 update:model-value 上的处理在 UInput 里没有触发
// Watch the value itself; the update:model-value handler never fired on UInput
watch(query, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => loadHistory(true), 300)
})

async function copy(it: HistoryItem) {
  try {
    await navigator.clipboard.writeText(it.text)
    copiedId.value = it.id
    setTimeout(() => { if (copiedId.value === it.id) copiedId.value = null }, 1500)
  } catch {
    notify.error('复制失败')
  }
}
async function remove(it: HistoryItem) {
  if (!await confirm({ title: '删除这条记录', message: '删除后找不回来，统计数字不受影响。', confirmText: '删除', danger: true })) return
  try {
    await api.deleteHistoryItem(it.id)
    items.value = items.value.filter(x => x.id !== it.id)
  } catch {
    notify.error('删除失败')
  }
}
async function clearAll() {
  if (!await confirm({ title: '清空听写记录', message: '全部记录都会删除且找不回来，统计数字不受影响。', confirmText: '全部清空', danger: true })) return
  try {
    await api.clearHistory()
    items.value = []
    hasMore.value = false
  } catch {
    notify.error('清空失败')
  }
}
const moreItems = [[{ label: '清空全部记录', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: clearAll }]]

async function openAxSettings() {
  try { await api.post('/api/permissions/accessibility') } catch { notify.error('没能打开系统设置，请手动打开：隐私与安全性 → 辅助功能') }
}

async function toggle() {
  try { await api.toggleRecording() } catch { notify.error('没能开始听写，后台还没准备好') }
}

onMounted(async () => {
  loadConfig()
  loadStats()
  loadHistory()
  poll = window.setInterval(async () => {
    try {
      const st = await api.getStatus()
      const was = recording.value
      recording.value = !!st.is_recording
      ready.value = !!st.ready
      axMissing.value = st.accessibility_trusted === false
      if (was && !recording.value) { loadStats(); if (!query.value) loadHistory() }   // 一句说完就刷新
    } catch { ready.value = false }
  }, 1000)
})
onUnmounted(() => { if (poll) clearInterval(poll) })
</script>

<style scoped>
.ax-alert { margin-bottom: 16px; }
.greet { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.key {
  display: inline-flex; align-items: center; padding: 1px 10px; font-size: 20px; font-weight: 600;
  border: 1px solid var(--separator-opaque); border-bottom-width: 3px; border-radius: 8px; background: var(--bg-card);
}
.state { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--label-secondary); white-space: nowrap; }
.state .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--label-quaternary); }
.state.ok .dot { background: var(--green); }
.state.rec .dot { background: var(--red); animation: pulse 1.2s infinite; }
@keyframes pulse { 50% { opacity: 0.35; } }

.top { display: grid; grid-template-columns: 1fr 240px; gap: 16px; margin-bottom: 28px; }
.tip { background: var(--bg-card); border: 1px solid var(--separator); border-radius: 12px; padding: 20px; display: flex; flex-direction: column; }
.tip-title { font-size: 16px; font-weight: 600; color: var(--label); }
.tip-desc { font-size: 13px; color: var(--label-secondary); line-height: 1.6; margin-top: 6px; }
.tip-actions { margin-top: auto; padding-top: 16px; display: flex; gap: 8px; }

.numbers { background: var(--bg-card); border: 1px solid var(--separator); border-radius: 12px; padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; }
.num { display: flex; align-items: baseline; gap: 6px; }
.num b { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--label); }
.num span { font-size: 12.5px; color: var(--label-secondary); }
/* 省下的时间是用 VoiceType 的回报，沿用旧版的蓝色强调 / time saved keeps the old blue emphasis */
.num.saved b { color: var(--accent); }
.week { border-top: 1px solid var(--separator); padding-top: 10px; margin-top: 2px; }
.week-bars { display: flex; align-items: flex-end; gap: 4px; height: 32px; margin-bottom: 6px; }
.week-bars span { flex: 1; border-radius: 3px 3px 0 0; background: var(--bg-fill-hover); }
.week-bars span.today { background: var(--accent); }
.week-foot { display: flex; justify-content: space-between; align-items: center; }
.all-stats { display: inline-flex; align-items: center; gap: 1px; font-size: 12px; color: var(--label-secondary); background: none; border: 0; cursor: pointer; padding: 0; }
.all-stats:hover { color: var(--accent); }

.list-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.entry { align-items: flex-start; }
.when { width: 44px; flex-shrink: 0; font-size: 12.5px; color: var(--label-tertiary); font-variant-numeric: tabular-nums; padding-top: 1px; }
.text { font-size: 14px; color: var(--label); line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
.src { margin-top: 4px; }
.acts { display: flex; gap: 2px; opacity: 0; transition: opacity 120ms; }
.entry:hover .acts { opacity: 1; }
.more { display: flex; justify-content: center; margin-top: 12px; }
</style>

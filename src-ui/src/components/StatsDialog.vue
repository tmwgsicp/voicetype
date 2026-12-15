<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  使用统计弹窗：从首页数字卡点开（照 Wispr Flow 的 Insights），放原"数据统计"页的 30 天趋势和场景分布。
  Usage stats dialog opened from the home numbers card, like Wispr Flow's insights:
  the old stats page's 30-day trend and scene breakdown.
-->
<template>
  <UModal v-model:open="open" title="使用统计" :ui="{ content: 'max-w-2xl' }">
    <template #body>
      <div class="stats">
        <div class="tiles">
          <div v-for="t in tiles" :key="t.label" class="tile">
            <b>{{ t.value }}</b><span>{{ t.label }}</span>
          </div>
        </div>

        <section>
          <div class="sec-head"><span>最近 30 天</span><span class="vt-meta">共 {{ fmt(daysTotal) }} 字</span></div>
          <div class="chart">
            <div v-for="d in days" :key="d.day" class="col" :title="`${d.day}：${d.chars} 字 / ${d.dictations} 次`">
              <span :style="{ height: barHeight(d.chars) }" :class="{ empty: !d.chars, today: d.day === todayKey }" />
            </div>
          </div>
          <div class="axis"><span>{{ days[0]?.day.slice(5) }}</span><span>今天</span></div>
        </section>

        <section>
          <div class="sec-head"><span>按场景</span><span class="vt-meta">累计字数</span></div>
          <div v-if="!scenes.length" class="vt-meta">还没有数据。</div>
          <div v-for="s in scenes" :key="s.scene" class="scene">
            <span class="scene-name">{{ sceneName(s.scene) }}</span>
            <div class="track"><div :style="{ width: scenePct(s.chars) }" /></div>
            <span class="scene-num">{{ fmt(s.chars) }}</span>
          </div>
        </section>

        <div v-if="summary.first_use" class="vt-meta">从 {{ summary.first_use }} 开始统计，按本机时间。</div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useApi } from '../composables/useApi'

const open = defineModel<boolean>('open', { default: false })
const api = useApi()

const summary = reactive<any>({})
const raw = ref<Array<{ day: string; chars: number; dictations: number }>>([])
const scenes = ref<Array<{ scene: string; chars: number }>>([])

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const todayKey = dayKey(new Date())
// 30 天补齐，没数据的天为 0 / fill all 30 days, missing ones as 0
const days = computed(() => {
  const map = new Map(raw.value.map(d => [d.day, d]))
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i))
    const k = dayKey(d)
    return map.get(k) || { day: k, chars: 0, dictations: 0 }
  })
})
const maxChars = computed(() => Math.max(1, ...days.value.map(d => d.chars)))
const daysTotal = computed(() => days.value.reduce((a, d) => a + d.chars, 0))
const scenesMax = computed(() => Math.max(1, ...scenes.value.map(s => s.chars)))

const tiles = computed(() => [
  { value: fmt(summary.total_dictations), label: '次听写' },
  { value: fmt(summary.week_chars), label: '字，本周' },
  { value: fmt(summary.active_days), label: '天用过' },
  { value: fmt(summary.streak_days), label: '天连续使用' },
])

const SCENE_NAMES: Record<string, string> = {
  general: '通用', terminal: '终端', code: '编程', chat: '聊天',
  email: '邮件', document: '文档', doc: '文档', browser: '浏览器', translate_to_en: '中译英',
}
function sceneName(s: string) { return SCENE_NAMES[s] || s || '未分类' }
function fmt(n: number) { return (n ?? 0).toLocaleString('en-US') }
function barHeight(c: number) { return `${Math.max(3, Math.round((c / maxChars.value) * 100))}%` }
function scenePct(c: number) { return `${Math.max(2, Math.round((c / scenesMax.value) * 100))}%` }

watch(open, async (v) => {
  if (!v) return
  try {
    const [s, d, sc] = await Promise.all([api.getStatsSummary(), api.getStatsDaily(30), api.getStatsScenes()])
    Object.assign(summary, s)
    raw.value = d.days || []
    scenes.value = sc.scenes || []
  } catch {}
}, { immediate: true })
</script>

<style scoped>
.stats { display: flex; flex-direction: column; gap: 22px; }
.tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.tile { border: 1px solid var(--separator); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; }
.tile b { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--label); }
.tile span { font-size: 12px; color: var(--label-secondary); }
.sec-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 13.5px; font-weight: 600; color: var(--label); margin-bottom: 10px; }
.chart { display: flex; align-items: flex-end; gap: 3px; height: 110px; }
.col { flex: 1; height: 100%; display: flex; align-items: flex-end; }
.col span { width: 100%; border-radius: 3px 3px 0 0; background: var(--label-tertiary, #b8b8b8); opacity: .55; }
.col span.empty { opacity: .2; }
.col span.today { background: var(--accent); opacity: 1; }
.col:hover span { opacity: 1; }
.axis { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--label-secondary); margin-top: 6px; }
.scene { display: grid; grid-template-columns: 72px 1fr 64px; align-items: center; gap: 10px; padding: 5px 0; font-size: 13px; }
.scene-name { color: var(--label); }
.track { height: 8px; border-radius: 4px; background: var(--bg-fill-hover); overflow: hidden; }
.track div { height: 100%; border-radius: 4px; background: var(--accent); }
.scene-num { text-align: right; font-variant-numeric: tabular-nums; color: var(--label-secondary); }
</style>

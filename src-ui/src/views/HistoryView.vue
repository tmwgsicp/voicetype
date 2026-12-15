<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <div class="content-grid">
    <div class="history-header">
      <UInput
        v-model="query"
        class="search"
        icon="i-lucide-search"
        placeholder="搜索历史听写…"
        @input="onSearch"
      />
      <UButton color="error" variant="outline" :disabled="!items.length" @click="onClear">清空历史</UButton>
    </div>

    <div v-if="loading" class="hint">加载中…</div>
    <div v-else-if="!items.length" class="hint">
      <template v-if="query">
        没有匹配「{{ query }}」的记录
        <UButton color="neutral" variant="outline" size="sm" class="ml-2" @click="query = ''; load()">清除搜索</UButton>
      </template>
      <template v-else>还没有听写历史，按 F9 说几句就会出现在这里</template>
    </div>

    <div v-else class="history-list">
      <div v-for="it in items" :key="it.id" class="history-item">
        <div class="item-main">
          <div class="item-text">{{ it.text }}</div>
          <div class="item-meta">
            <span>{{ it.time }}</span>
            <UBadge v-if="it.scene" color="primary" variant="soft" size="sm">{{ sceneName(it.scene) }}</UBadge>
            <span class="chars">{{ it.chars }} 字</span>
          </div>
        </div>
        <div class="item-actions">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            title="复制"
            :icon="copiedId === it.id ? 'i-lucide-check' : 'i-lucide-copy'"
            @click="copy(it)"
          >{{ copiedId === it.id ? '已复制' : '复制' }}</UButton>
          <UButton color="error" variant="outline" size="sm" title="删除" @click="remove(it)">删除</UButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useFeedback } from '../composables/useFeedback'
import { useApi } from '../composables/useApi'

interface HistoryItem {
  id: number; ts: number; time: string; text: string; scene: string | null; app: string | null; chars: number
}

const api = useApi()
const { notify, confirm } = useFeedback()
const items = ref<HistoryItem[]>([])
const query = ref('')
const loading = ref(true)
const copiedId = ref<number | null>(null)
let searchTimer: number | null = null

const SCENE_NAMES: Record<string, string> = {
  general: '通用', terminal: '终端', code: '编程', chat: '聊天',
  email: '邮件', document: '文档', translate_to_en: '中译英',
}
function sceneName(s: string) { return SCENE_NAMES[s] || s }

async function load() {
  loading.value = true
  try {
    const res = await api.getHistory(100, 0, query.value.trim())
    items.value = res.items || []
  } catch (e) {
    console.error('Failed to load history:', e)
  } finally {
    loading.value = false
  }
}

function onSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = window.setTimeout(load, 300)
}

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
  if (!await confirm({ title: '删除记录', message: '确定删除这条记录吗？', confirmText: '删除', danger: true })) return
  try {
    await api.deleteHistoryItem(it.id)
    items.value = items.value.filter(x => x.id !== it.id)
  } catch {
    notify.error('删除失败')
  }
}

async function onClear() {
  if (!await confirm({ title: '清空历史', message: '确定清空全部听写历史吗？（统计数据不受影响）', confirmText: '清空', danger: true })) return
  try {
    await api.clearHistory()
    items.value = []
    notify.success('历史已清空')
  } catch {
    notify.error('清空失败')
  }
}

onMounted(load)
</script>

<style scoped>
.content-grid { max-width: 900px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-md); }

.history-header { display: flex; gap: var(--space-md); align-items: center; }
.search { flex: 1; }
.hint { text-align: center; color: var(--text-muted); padding: var(--space-xl); font-size: var(--font-sm); }

.history-list { display: flex; flex-direction: column; gap: var(--space-sm); }
.history-item {
  display: flex; align-items: flex-start; gap: var(--space-md);
  background: var(--bg-card); border: 1px solid var(--border-light); border-radius: var(--radius-base);
  padding: var(--space-md); box-shadow: var(--shadow-light);
}
.item-main { flex: 1; min-width: 0; }
.item-text { font-size: var(--font-sm); color: var(--text-primary); line-height: 1.5; word-break: break-word; }
.item-meta { display: flex; gap: var(--space-md); align-items: center; margin-top: 6px; font-size: var(--font-xs); color: var(--text-muted); }
.chars { color: var(--text-secondary); }

.item-actions { display: flex; gap: var(--space-xs); flex-shrink: 0; }
</style>

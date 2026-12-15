<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  文本动作编辑器：增删改「文本编辑菜单」（选中文字按 F8）里的预设动作。
  每个动作 = 名称 + 说明 + 给 AI 的改写指令（prompt）。存进 config.text_actions，保存即时生效。
-->
<template>
  <div class="ta-manager">
    <UAlert color="primary" variant="subtle" icon="i-lucide-lightbulb">
      <template #description>
        这些动作会出现在「文本编辑菜单」里（选中文字按 <b>F8</b>）。可自由增删改：动作名、一句话说明，以及给 AI 的改写指令。改完点<b>保存</b>即时生效。
      </template>
    </UAlert>

    <div class="ta-list">
      <div v-for="(a, i) in actions" :key="a.id" class="ta-card">
        <div class="ta-card-head">
          <div class="ta-fields">
            <UInput v-model="a.label" class="ta-label" placeholder="动作名（如 翻译）" :maxlength="8" />
            <UInput v-model="a.hint" class="ta-hint" placeholder="一句话说明（如 中英互译）" :maxlength="20" />
          </div>
          <div class="ta-ops">
            <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-up" square :disabled="i === 0" title="上移" aria-label="上移" @click="move(i, -1)" />
            <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-down" square :disabled="i === actions.length - 1" title="下移" aria-label="下移" @click="move(i, 1)" />
            <UButton color="error" variant="ghost" icon="i-lucide-x" square title="删除" aria-label="删除" @click="remove(i)" />
          </div>
        </div>
        <UTextarea
          v-model="a.prompt"
          class="w-full"
          :rows="2"
          placeholder="给 AI 的改写指令，例如：把下面的文本翻译成英文，保持原意…"
        />
      </div>
      <p v-if="actions.length === 0" class="ta-empty">还没有动作，点下方「添加动作」或「恢复默认」。</p>
    </div>

    <div class="ta-actions-row">
      <UButton color="neutral" variant="outline" icon="i-lucide-plus" label="添加动作" @click="add" />
      <UButton color="neutral" variant="outline" icon="i-lucide-rotate-ccw" label="恢复默认" @click="resetDefault" />
      <span class="spacer"></span>
      <span v-if="msg" class="ta-msg" :class="msgType">{{ msg }}</span>
      <UButton color="primary" :loading="saving" :label="saving ? '保存中…' : '保存'" @click="save" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useApi } from '../composables/useApi'

interface TA { id: string; label: string; hint: string; prompt: string }

const api = useApi()
const actions = ref<TA[]>([])
let defaults: TA[] = []
const saving = ref(false)
const msg = ref('')
const msgType = ref<'ok' | 'err'>('ok')

function uid() {
  return 'act-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
}

function flash(m: string, t: 'ok' | 'err' = 'ok') {
  msg.value = m
  msgType.value = t
  setTimeout(() => { if (msg.value === m) msg.value = '' }, 3200)
}

async function load() {
  try {
    const r = await api.get<{ actions: TA[]; defaults: TA[] }>('/api/edit/actions/full')
    actions.value = (r.actions || []).map(a => ({ ...a }))
    defaults = (r.defaults || []).map(a => ({ ...a }))
  } catch {
    flash('加载失败', 'err')
  }
}

function add() {
  actions.value.push({ id: uid(), label: '', hint: '', prompt: '' })
}
function remove(i: number) {
  actions.value.splice(i, 1)
}
function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= actions.value.length) return
  const arr = actions.value
  ;[arr[i], arr[j]] = [arr[j], arr[i]]
}
function resetDefault() {
  actions.value = defaults.map(a => ({ ...a }))
  flash('已载入默认，记得点保存', 'ok')
}

async function save() {
  const clean = actions.value
    .map(a => ({ id: a.id, label: (a.label || '').trim(), hint: (a.hint || '').trim(), prompt: (a.prompt || '').trim() }))
    .filter(a => a.label && a.prompt)
  if (!clean.length) {
    flash('至少保留一个填了「名称」和「指令」的动作', 'err')
    return
  }
  const dropped = actions.value.length - clean.length
  saving.value = true
  try {
    await api.saveConfig({ text_actions: clean })
    await load()
    flash(dropped > 0 ? `已保存（跳过 ${dropped} 个未填完整的）` : '已保存，菜单即时生效', 'ok')
  } catch {
    flash('保存失败', 'err')
  }
  saving.value = false
}

onMounted(load)
</script>

<style scoped>
.ta-manager { display: flex; flex-direction: column; gap: var(--space-lg); }
.ta-manager :deep(b) { color: var(--label); font-weight: var(--font-semibold); }

.ta-list { display: flex; flex-direction: column; gap: var(--space-md); }

.ta-card {
  background: var(--bg-card);
  border: 1px solid var(--separator);
  border-radius: var(--radius-card);
  padding: var(--space-md);
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.ta-card-head { display: flex; align-items: flex-start; gap: var(--space-sm); }
.ta-fields { display: flex; gap: var(--space-sm); flex: 1; min-width: 0; }

.ta-label { width: 120px; flex-shrink: 0; }
.ta-label :deep(input) { font-weight: var(--font-medium); }
.ta-hint { flex: 1; min-width: 0; }

.ta-ops { display: flex; gap: 4px; flex-shrink: 0; }

.ta-empty { color: var(--label-tertiary); font-size: var(--text-subhead); padding: var(--space-lg); text-align: center; }

.ta-actions-row { display: flex; align-items: center; gap: var(--space-sm); }
.spacer { flex: 1; }

.ta-msg { font-size: var(--text-subhead); }
.ta-msg.ok { color: var(--green); }
.ta-msg.err { color: var(--red); }
</style>

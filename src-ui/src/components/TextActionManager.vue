<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  文本动作编辑器：增删改「文本编辑菜单」（选中文字按 F8）里的预设动作。
  每个动作 = 名称 + 说明 + 给 AI 的改写指令（prompt）。存进 config.text_actions，保存即时生效。
-->
<template>
  <div class="vt-page">
    <div class="vt-page-head">
      <div>
        <h1 class="vt-title">文本动作</h1>
        <p class="vt-subtitle">选中文字后按 <span class="vt-kbd">F8</span>，菜单里会列出这些动作。</p>
      </div>
      <div class="head-actions">
        <UDropdownMenu :items="moreItems" :content="{ align: 'end' }">
          <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" square title="更多" aria-label="更多" />
        </UDropdownMenu>
        <UButton color="neutral" icon="i-lucide-plus" @click="openAdd">新动作</UButton>
      </div>
    </div>

    <div v-if="actions.length === 0" class="vt-list">
      <div class="vt-empty">
        <UIcon name="i-lucide-wand-sparkles" class="vt-empty-icon" />
        <p>还没有文本动作。</p>
        <p class="vt-meta empty-next">点「新动作」添加，或在「更多」里恢复默认。</p>
      </div>
    </div>

    <div v-else class="vt-list">
      <div
        v-for="(a, i) in actions"
        :key="a.id"
        class="vt-row vt-row-hover ta-row"
        @click="openEdit(i)"
      >
        <div class="vt-row-main">
          <div class="vt-row-title">
            {{ a.label }}<span v-if="a.hint" class="vt-meta ta-hint">{{ a.hint }}</span>
          </div>
          <div class="vt-row-desc ta-prompt">{{ a.prompt }}</div>
        </div>
        <div class="row-ops" @click.stop>
          <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-up" size="sm" square :disabled="i === 0 || saving" title="上移" aria-label="上移" @click="move(i, -1)" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-down" size="sm" square :disabled="i === actions.length - 1 || saving" title="下移" aria-label="下移" @click="move(i, 1)" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-square-pen" size="sm" square title="编辑" aria-label="编辑" @click="openEdit(i)" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-trash-2" size="sm" square :disabled="saving" title="删除" aria-label="删除" @click="remove(i)" />
        </div>
      </div>
    </div>

    <UModal
      v-model:open="dialogOpen"
      :title="editIndex === null ? '新动作' : '编辑动作'"
    >
      <template #body>
        <div class="dialog-form">
          <UFormField label="动作名" required>
            <UInput v-model="form.label" placeholder="如 翻译" :maxlength="8" class="w-full" />
          </UFormField>
          <UFormField label="一句话说明">
            <UInput v-model="form.hint" placeholder="如 中英互译" :maxlength="20" class="w-full" />
          </UFormField>
          <UFormField label="给 AI 的改写指令" required>
            <UTextarea
              v-model="form.prompt"
              class="w-full"
              :rows="5"
              placeholder="例如：把下面的文本翻译成英文，保持原意…"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="dialog-btn-row">
          <UButton color="neutral" variant="outline" @click="dialogOpen = false">取消</UButton>
          <UButton color="neutral" :loading="saving" @click="submitDialog">保存</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useApi } from '../composables/useApi'
import { useFeedback } from '../composables/useFeedback'

interface TA { id: string; label: string; hint: string; prompt: string }

const api = useApi()
const { notify, confirm } = useFeedback()
const actions = ref<TA[]>([])
let defaults: TA[] = []
const saving = ref(false)

const dialogOpen = ref(false)
const editIndex = ref<number | null>(null)
const form = ref<TA>({ id: '', label: '', hint: '', prompt: '' })

const moreItems = [[
  { label: '恢复默认', icon: 'i-lucide-rotate-ccw', onSelect: () => { resetDefault() } },
]]

function uid() {
  return 'act-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
}

async function load() {
  try {
    const r = await api.get<{ actions: TA[]; defaults: TA[] }>('/api/edit/actions/full')
    actions.value = (r.actions || []).map(a => ({ ...a }))
    defaults = (r.defaults || []).map(a => ({ ...a }))
  } catch {
    notify.error('加载失败')
  }
}

function openAdd() {
  editIndex.value = null
  form.value = { id: uid(), label: '', hint: '', prompt: '' }
  dialogOpen.value = true
}
function openEdit(i: number) {
  editIndex.value = i
  form.value = { ...actions.value[i] }
  dialogOpen.value = true
}

async function submitDialog() {
  if (!form.value.label.trim() || !form.value.prompt.trim()) {
    notify.warning('请填写动作名和改写指令')
    return
  }
  const next = actions.value.slice()
  if (editIndex.value === null) next.push({ ...form.value })
  else next[editIndex.value] = { ...form.value }
  if (await save(next)) dialogOpen.value = false
}

async function remove(i: number) {
  const a = actions.value[i]
  if (!await confirm({ title: '删除动作', message: `确定删除「${a.label || '未命名'}」？`, confirmText: '删除', danger: true })) return
  await save(actions.value.filter((_, j) => j !== i))
}

async function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= actions.value.length) return
  const arr = actions.value.slice()
  ;[arr[i], arr[j]] = [arr[j], arr[i]]
  await save(arr)
}

async function resetDefault() {
  if (!await confirm({ title: '恢复默认', message: '当前的动作会被默认动作替换。', confirmText: '恢复' })) return
  await save(defaults.map(a => ({ ...a })))
}

// 每次改动都整表写回 config.text_actions，菜单即时生效；失败时重新拉取，保持界面与服务端一致。
// Every change writes the whole list back; on failure reload so the page matches the server.
async function save(list: TA[]): Promise<boolean> {
  const clean = list
    .map(a => ({ id: a.id, label: (a.label || '').trim(), hint: (a.hint || '').trim(), prompt: (a.prompt || '').trim() }))
    .filter(a => a.label && a.prompt)
  if (!clean.length) {
    notify.warning('至少保留一个填了「名称」和「指令」的动作')
    return false
  }
  const dropped = list.length - clean.length
  saving.value = true
  try {
    await api.saveConfig({ text_actions: clean })
    await load()
    notify.success(dropped > 0 ? `已保存（跳过 ${dropped} 个未填完整的）` : '已保存，菜单即时生效')
    return true
  } catch {
    notify.error('保存失败')
    await load()
    return false
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.head-actions { display: flex; align-items: center; gap: 8px; }

.ta-hint { margin-left: 8px; font-weight: 400; }
.ta-prompt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 操作按钮只在悬停时出现 / row actions appear on hover */
.row-ops { display: flex; gap: 2px; flex-shrink: 0; opacity: 0; transition: opacity 120ms; }
.ta-row:hover .row-ops,
.row-ops:focus-within { opacity: 1; }

.empty-next { margin-top: 4px; }

.dialog-form { display: flex; flex-direction: column; gap: var(--space-md); }
.dialog-btn-row { display: flex; justify-content: flex-end; gap: var(--space-sm); width: 100%; }
</style>

<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  词典页：识别后把常听错的词替换成正确写法（错词 → 正确词）。
  Dictionary page: replacement rules applied to recognised text (wrong -> correct).
-->
<template>
  <div class="vt-page">
    <div class="vt-page-head">
      <div>
        <h1 class="vt-title">词典</h1>
        <p class="vt-subtitle">把常被听错的词、产品名、人名纠正成正确写法。</p>
      </div>
      <div class="head-actions">
        <UDropdownMenu :items="moreItems" :content="{ align: 'end' }">
          <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" square title="更多" aria-label="更多" />
        </UDropdownMenu>
        <UButton color="primary" icon="i-lucide-plus" @click="showAddDialog = true">新词</UButton>
      </div>
    </div>

    <!-- 快速添加：照 Superwhisper，一行输入，回车即加 / Quick add, Enter to submit -->
    <div class="quick-add">
      <input
        ref="quickWrongEl"
        v-model="quickWrong"
        class="quick-input"
        placeholder="听错的词，例如：克劳德库德"
        @keydown.enter.prevent="onQuickWrongEnter"
      />
      <UIcon name="i-lucide-arrow-right" class="quick-arrow" />
      <input
        ref="quickCorrectEl"
        v-model="quickCorrect"
        class="quick-input"
        placeholder="替换为，例如：Claude Code"
        @keydown.enter.prevent="quickAdd"
      />
      <span class="vt-kbd">Enter</span>
    </div>

    <div class="filter-row">
      <UTabs
        v-model="categoryTab"
        :items="categoryTabs"
        :content="false"
        variant="pill"
        size="sm"
      />
      <span class="vt-meta">已启用 {{ enabledCount }} / {{ rules.length }}</span>
    </div>

    <div v-if="filteredRules.length === 0" class="vt-list">
      <div class="vt-empty">
        <UIcon name="i-lucide-book-a" class="vt-empty-icon" />
        <p>{{ rules.length === 0 ? '词典还是空的。' : '这个分类下没有词。' }}</p>
        <p class="vt-meta empty-next">在上方输入听错的词和正确写法，按 Enter 添加。</p>
      </div>
    </div>

    <div v-else class="vt-list">
      <div
        v-for="rule in filteredRules"
        :key="rule.id"
        :class="['vt-row', 'vt-row-hover', 'rule-row', { disabled: !rule.enabled }]"
        @click="editRule(rule)"
      >
        <div class="vt-row-main">
          <div class="vt-row-title rule-pair">
            <span :class="['rule-word', { wrong: rule.correct !== rule.wrong }]">{{ rule.wrong }}</span>
            <!-- 错词与正确词相同（导入的纯术语）时只显示一个词 / plain term when both sides match -->
            <template v-if="rule.correct !== rule.wrong">
              <span class="rule-arrow"><UIcon name="i-lucide-arrow-right" /></span>
              <span class="rule-word right">{{ rule.correct }}</span>
            </template>
          </div>
          <div class="vt-meta rule-meta">
            {{ categoryDisplayName(rule.category) }}<template v-if="rule.case_sensitive"> · 区分大小写</template><template v-if="rule.whole_word"> · 全词匹配</template>
          </div>
        </div>
        <div class="row-ops" @click.stop>
          <UButton color="neutral" variant="ghost" icon="i-lucide-square-pen" size="sm" square title="编辑" aria-label="编辑" @click="editRule(rule)" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-trash-2" size="sm" square title="删除" aria-label="删除" @click="deleteRule(rule)" />
        </div>
        <USwitch :model-value="rule.enabled" @click.stop @update:model-value="toggleRule(rule)" />
      </div>
    </div>

    <!-- Add/Edit Dialog -->
    <UModal
      :open="showAddDialog || showEditDialog"
      :title="showEditDialog ? '编辑词条' : '新词'"
      @update:open="(v: boolean) => { if (!v) closeDialog() }"
    >
      <template #body>
        <div class="dialog-form">
          <UFormField label="听错的词" required>
            <UInput v-model="formData.wrong" placeholder="例如：克劳德库德" class="w-full" />
          </UFormField>
          <UFormField label="替换为" required>
            <UInput v-model="formData.correct" placeholder="例如：Claude Code" class="w-full" />
          </UFormField>
          <UFormField label="分类">
            <USelect v-model="formData.category" :items="categoryOptions" class="w-full" />
          </UFormField>
          <UCheckbox v-model="formData.case_sensitive" label="区分大小写" />
          <UCheckbox v-model="formData.whole_word" label="全词匹配（仅匹配独立单词）" />
        </div>
      </template>
      <template #footer>
        <div class="dialog-btn-row">
          <UButton color="neutral" variant="outline" @click="closeDialog">取消</UButton>
          <UButton color="primary" @click="saveRule">保存</UButton>
        </div>
      </template>
    </UModal>

    <!-- Import Dialog -->
    <UModal v-model:open="showImportDialog" title="导入词典">
      <template #body>
        <div class="dialog-form">
          <UFormField label="JSON 数据">
            <UTextarea
              v-model="importData"
              :rows="10"
              placeholder='{"rules": [{"wrong": "...", "correct": "..."}]}'
              class="w-full"
              :ui="{ base: 'font-mono' }"
            />
          </UFormField>
          <UCheckbox v-model="importMerge" label="合并模式（不清空现有词条）" />
        </div>
      </template>
      <template #footer>
        <div class="dialog-btn-row">
          <UButton color="neutral" variant="outline" @click="showImportDialog = false">取消</UButton>
          <UButton color="primary" @click="importRules">导入</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useFeedback } from '../composables/useFeedback'
import { useApi } from '../composables/useApi'

const api = useApi()
const { notify, confirm } = useFeedback()

interface Rule {
  id: string
  wrong: string
  correct: string
  category: string
  enabled: boolean
  case_sensitive: boolean
  whole_word: boolean
}

const rules = ref<Rule[]>([])
const selectedCategory = ref<string | null>(null)
const ALL = '__all__'
// UTabs 的值不能是 null，用哨兵值映射 selectedCategory / UTabs needs a non-null value
const categoryTab = computed({
  get: () => selectedCategory.value ?? ALL,
  set: (v: string | number) => { selectedCategory.value = v === ALL ? null : String(v) },
})
const showAddDialog = ref(false)
const showEditDialog = ref(false)
const showImportDialog = ref(false)

const formData = ref({
  id: '',
  wrong: '',
  correct: '',
  category: 'general',
  case_sensitive: false,
  whole_word: false,
})

const categoryOptions = [
  { label: '通用', value: 'general' },
  { label: '技术术语', value: 'tech' },
  { label: '产品名', value: 'product' },
  { label: '人名', value: 'person' },
  { label: '自定义', value: 'custom' },
]

const importData = ref('')
const importMerge = ref(true)

const enabledCount = computed(() => rules.value.filter(r => r.enabled).length)

const categories = computed(() => {
  const cats = new Set(rules.value.map(r => r.category))
  return Array.from(cats).sort()
})

const filteredRules = computed(() => {
  if (selectedCategory.value === null) {
    return rules.value
  }
  return rules.value.filter(r => r.category === selectedCategory.value)
})

const categoryTabs = computed(() => [
  { label: `全部 ${rules.value.length}`, value: ALL },
  ...categories.value.map(cat => ({ label: `${categoryDisplayName(cat)} ${categoryCount(cat)}`, value: cat })),
])

const moreItems = [[
  { label: '导入', icon: 'i-lucide-upload', onSelect: () => { showImportDialog.value = true } },
  { label: '导出', icon: 'i-lucide-download', onSelect: () => { exportRules() } },
]]

const quickWrong = ref('')
const quickCorrect = ref('')
const quickWrongEl = ref<HTMLInputElement | null>(null)
const quickCorrectEl = ref<HTMLInputElement | null>(null)

// 第一个框回车：没填替换词就跳到第二个框 / Enter in the first box moves on when the second is empty
const onQuickWrongEnter = () => {
  if (!quickWrong.value.trim()) return
  if (!quickCorrect.value.trim()) {
    quickCorrectEl.value?.focus()
    return
  }
  quickAdd()
}

const quickAdd = async () => {
  const wrong = quickWrong.value.trim()
  const correct = quickCorrect.value.trim()
  if (!wrong) {
    quickWrongEl.value?.focus()
    return
  }
  if (!correct) {
    quickCorrectEl.value?.focus()
    return
  }
  try {
    await api.post('/api/rules', {
      id: '',
      wrong,
      correct,
      category: selectedCategory.value ?? 'general',
      case_sensitive: false,
      whole_word: false,
    })
    notify.success('已添加')
    quickWrong.value = ''
    quickCorrect.value = ''
    quickWrongEl.value?.focus()
    await loadRules()
  } catch (error) {
    notify.error('保存失败')
    console.error(error)
  }
}

const categoryDisplayName = (cat: string) => {
  const names: Record<string, string> = {
    general: '通用',
    tech: '技术术语',
    product: '产品名',
    person: '人名',
    custom: '自定义',
  }
  return names[cat] || cat
}

const categoryCount = (cat: string) => {
  return rules.value.filter(r => r.category === cat).length
}

const loadRules = async () => {
  try {
    const data = await api.get('/api/rules')
    rules.value = data.rules
  } catch (error) {
    notify.error('加载词典失败')
    console.error(error)
  }
}

const editRule = (rule: Rule) => {
  formData.value = { ...rule }
  showEditDialog.value = true
}

const saveRule = async () => {
  if (!formData.value.wrong || !formData.value.correct) {
    notify.warning('请填写听错的词和替换为')
    return
  }

  try {
    const isEdit = !!formData.value.id
    
    if (isEdit) {
      await api.put(`/api/rules/${formData.value.id}`, formData.value)
      notify.success('已更新')
    } else {
      await api.post('/api/rules', formData.value)
      notify.success('已添加')
    }
    
    closeDialog()
    await loadRules()
  } catch (error) {
    notify.error('保存失败')
    console.error(error)
  }
}

const toggleRule = async (rule: Rule) => {
  try {
    await api.put(`/api/rules/${rule.id}`, { enabled: !rule.enabled })
    rule.enabled = !rule.enabled
  } catch (error) {
    notify.error('更新失败')
    console.error(error)
  }
}

const deleteRule = async (rule: Rule) => {
  if (!await confirm({ title: '删除词条', message: `确定删除「${rule.wrong} → ${rule.correct}」？`, confirmText: '删除', danger: true })) return

  try {
    await api.del(`/api/rules/${rule.id}`)
    notify.success('已删除')
    await loadRules()
  } catch (error) {
    notify.error('删除失败')
    console.error(error)
  }
}

const exportRules = async () => {
  try {
    const data = await api.get('/api/rules/export/json')
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'voicetype-rules.json'
    a.click()
    URL.revokeObjectURL(url)
    
    notify.success('词典已导出')
  } catch (error) {
    notify.error('导出失败')
    console.error(error)
  }
}

const importRules = async () => {
  try {
    const data = JSON.parse(importData.value)
    
    const result = await api.post('/api/rules/import', {
      rules: data.rules,
      merge: importMerge.value,
    })
    
    notify.success(`已导入 ${result.imported} 条`)
    showImportDialog.value = false
    importData.value = ''
    await loadRules()
  } catch (error) {
    notify.error('导入失败：格式错误')
    console.error(error)
  }
}

const closeDialog = () => {
  showAddDialog.value = false
  showEditDialog.value = false
  formData.value = {
    id: '',
    wrong: '',
    correct: '',
    category: 'general',
    case_sensitive: false,
    whole_word: false,
  }
}

onMounted(() => {
  loadRules()
})
</script>

<style scoped>
.head-actions { display: flex; align-items: center; gap: 8px; }

.quick-add {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  height: 44px;
  margin-bottom: 16px;
  background: var(--bg-card);
  border: 1px solid var(--separator);
  border-radius: 12px;
}
.quick-add:focus-within { border-color: var(--label-tertiary); }
.quick-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
  color: var(--label);
}
.quick-input::placeholder { color: var(--label-tertiary); }
.quick-arrow { color: var(--label-tertiary); flex-shrink: 0; }

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.rule-row.disabled .vt-row-main { opacity: 0.45; }
.rule-pair { display: flex; align-items: center; gap: 10px; min-width: 0; }
.rule-word { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 旧版的红错绿对：一眼看出把什么改成了什么 / the old red-wrong, green-right pairing */
.rule-word.wrong { color: var(--red); }
.rule-word.right { color: var(--green); font-weight: 500; }
.rule-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 5px;
  background: var(--bg-fill);
  color: var(--label-secondary);
  font-size: 13px;
}
.rule-meta { margin-top: 2px; }

/* 编辑/删除只在悬停时出现 / row actions appear on hover */
.row-ops { display: flex; gap: 2px; opacity: 0; transition: opacity 120ms; }
.rule-row:hover .row-ops,
.row-ops:focus-within { opacity: 1; }

.empty-next { margin-top: 4px; }

.dialog-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.dialog-btn-row {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-sm);
  width: 100%;
}
</style>

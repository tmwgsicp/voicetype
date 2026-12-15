<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <div class="rule-manager">
    <div class="content-grid">
      <section class="unified-card">
        <div class="card-header">
          <span class="card-title">术语规则管理</span>
        </div>

        <UAlert
          class="card-hint"
          color="primary"
          variant="subtle"
          icon="i-lucide-info"
          description="自动纠正语音识别中的专业术语、产品名、人名等常见错误"
        />

        <!-- Form Section: Stats & Actions -->
        <div class="form-section">
          <div class="stats-actions-row">
            <div class="stats-group">
              <UBadge color="neutral" variant="soft" size="lg">
                总规则 <span class="stat-value">{{ rules.length }}</span>
              </UBadge>
              <UBadge color="neutral" variant="soft" size="lg">
                已启用 <span class="stat-value">{{ enabledCount }}</span>
              </UBadge>
            </div>
            <div class="actions-group">
              <UButton color="neutral" variant="outline" icon="i-lucide-upload" @click="showImportDialog = true">导入</UButton>
              <UButton color="neutral" variant="outline" icon="i-lucide-download" @click="exportRules">导出</UButton>
              <UButton color="primary" icon="i-lucide-plus" @click="showAddDialog = true">新建规则</UButton>
            </div>
          </div>
        </div>

        <!-- Form Section: Category Filter -->
        <div class="form-section">
          <h3 class="form-section-title">分类筛选</h3>
          <div class="category-filter">
            <UButton
              :color="selectedCategory === null ? 'primary' : 'neutral'"
              :variant="selectedCategory === null ? 'solid' : 'outline'"
              @click="selectedCategory = null"
            >
              全部 ({{ rules.length }})
            </UButton>
            <UButton
              v-for="cat in categories"
              :key="cat"
              :color="selectedCategory === cat ? 'primary' : 'neutral'"
              :variant="selectedCategory === cat ? 'solid' : 'outline'"
              @click="selectedCategory = cat"
            >
              {{ categoryDisplayName(cat) }} ({{ categoryCount(cat) }})
            </UButton>
          </div>
        </div>

        <!-- Form Section: Rules List -->
        <div class="form-section" style="border-bottom: none;">
          <h3 class="form-section-title">规则列表</h3>
          <div class="rules-list">
            <div v-if="filteredRules.length === 0" class="empty-state">
              <p>暂无规则，点击"新建规则"添加第一条</p>
            </div>

            <div
              v-for="rule in filteredRules"
              :key="rule.id"
              :class="['rule-item', { disabled: !rule.enabled }]"
            >
              <div class="rule-content">
                <div class="rule-main">
                  <span class="rule-wrong">{{ rule.wrong }}</span>
                  <UIcon name="i-lucide-arrow-right" class="rule-arrow" />
                  <span class="rule-correct">{{ rule.correct }}</span>
                </div>
                <div class="rule-meta">
                  <UBadge color="neutral" variant="soft">{{ categoryDisplayName(rule.category) }}</UBadge>
                  <UBadge v-if="rule.case_sensitive" color="warning" variant="soft">区分大小写</UBadge>
                  <UBadge v-if="rule.whole_word" color="warning" variant="soft">全词匹配</UBadge>
                </div>
              </div>
              <div class="rule-actions-cell">
                <USwitch :model-value="rule.enabled" @update:model-value="toggleRule(rule)" />
                <UButton
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-square-pen"
                  square
                  title="编辑"
                  aria-label="编辑"
                  @click="editRule(rule)"
                />
                <UButton
                  color="error"
                  variant="ghost"
                  icon="i-lucide-trash-2"
                  square
                  title="删除"
                  aria-label="删除"
                  @click="deleteRule(rule)"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Add/Edit Dialog -->
    <UModal
      :open="showAddDialog || showEditDialog"
      :title="showEditDialog ? '编辑规则' : '新建规则'"
      @update:open="(v: boolean) => { if (!v) closeDialog() }"
    >
      <template #body>
        <div class="dialog-form">
          <UFormField label="错误发音" required>
            <UInput v-model="formData.wrong" placeholder="例如：克劳德库德" class="w-full" />
          </UFormField>
          <UFormField label="正确写法" required>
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
    <UModal v-model:open="showImportDialog" title="导入规则">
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
          <UCheckbox v-model="importMerge" label="合并模式（不清空现有规则）" />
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
    notify.error('加载规则失败')
    console.error(error)
  }
}

const editRule = (rule: Rule) => {
  formData.value = { ...rule }
  showEditDialog.value = true
}

const saveRule = async () => {
  if (!formData.value.wrong || !formData.value.correct) {
    notify.warning('请填写错误发音和正确写法')
    return
  }

  try {
    const isEdit = !!formData.value.id
    
    if (isEdit) {
      await api.put(`/api/rules/${formData.value.id}`, formData.value)
      notify.success('规则已更新')
    } else {
      await api.post('/api/rules', formData.value)
      notify.success('规则已创建')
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
  if (!await confirm({ title: '删除规则', message: `确定删除规则「${rule.wrong} → ${rule.correct}」？`, confirmText: '删除', danger: true })) return

  try {
    await api.del(`/api/rules/${rule.id}`)
    notify.success('规则已删除')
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
    
    notify.success('规则已导出')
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
    
    notify.success(`已导入 ${result.imported} 条规则`)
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
.rule-manager {
  padding: 0;
}

.content-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-lg);
}

.unified-card {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-large);
  box-shadow: var(--shadow-light);
  overflow: hidden;
}

.card-header {
  padding: var(--space-lg);
  border-bottom: 1px solid var(--border-light);
  background: var(--bg-secondary);
}

.card-title {
  font-size: 18px;
  font-weight: var(--font-semibold);
  color: var(--text-primary);
}

.card-hint {
  margin: var(--space-lg);
  width: auto;
}

.form-section {
  padding: var(--space-lg);
  border-bottom: 1px solid var(--border-light);
}

.form-section:last-child {
  border-bottom: none;
}

.form-section-title {
  font-size: 16px;
  font-weight: var(--font-semibold);
  margin-bottom: var(--space-md);
}

.stats-actions-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-md);
}

.stats-group {
  display: flex;
  gap: var(--space-md);
}

.stat-value {
  margin-left: var(--space-xs);
  font-size: var(--font-base);
  font-weight: var(--font-bold);
  color: var(--primary-color);
}

.actions-group {
  display: flex;
  gap: var(--space-sm);
}

.category-filter {
  display: flex;
  gap: var(--space-sm);
  flex-wrap: wrap;
}

.empty-state {
  padding: var(--space-xl);
  text-align: center;
  color: var(--text-secondary);
}

.rule-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-md) var(--space-lg);
  border-bottom: 1px solid var(--border-light);
  transition: background var(--duration-fast);
}

.rule-item:last-child {
  border-bottom: none;
}

.rule-item:hover {
  background: var(--bg-secondary);
}

.rule-item.disabled {
  opacity: 0.5;
}

.rule-content {
  flex: 1;
}

.rule-main {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  margin-bottom: var(--space-sm);
  font-size: var(--font-base);
}

.rule-wrong {
  color: var(--error-color);
  font-weight: var(--font-semibold);
}

.rule-arrow {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.rule-correct {
  color: var(--success-color);
  font-weight: var(--font-semibold);
}

.rule-meta {
  display: flex;
  gap: var(--space-sm);
}

.rule-actions-cell {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

@media (max-width: 900px) {
  .stats-actions-row {
    flex-direction: column;
    align-items: stretch;
  }
}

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

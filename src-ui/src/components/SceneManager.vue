<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <div class="scene-manager">
    <div class="content-grid">
      <section class="unified-card">
        <div class="card-header">
          <span class="card-title">场景管理</span>
        </div>

        <UAlert
          class="card-hint"
          color="primary"
          variant="subtle"
          icon="i-lucide-info"
          description="根据不同应用和场景自动调整 LLM 提示词,提供更精准的语音输入体验"
        />

        <!-- Form Section: Stats & Actions -->
        <div class="form-section">
          <div class="stats-actions-row">
            <div class="stats-group">
              <span class="stat-badge">
                <span class="stat-label">总场景</span>
                <span class="stat-value">{{ scenes.length }}</span>
              </span>
              <span class="stat-badge">
                <span class="stat-label">自定义</span>
                <span class="stat-value">{{ customCount }}</span>
              </span>
            </div>
            <div class="actions-group">
              <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-upload" label="导入" @click="showImportDialog = true" />
              <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-download" label="导出" @click="exportScenes" />
              <UButton color="primary" icon="i-lucide-plus" label="新建场景" @click="showAddDialog = true" />
            </div>
          </div>
        </div>

        <!-- Active Scene Banner -->
        <div v-if="activeScene" class="form-section active-scene-section">
          <div class="active-scene-banner">
            <div class="banner-content">
              <span class="scene-icon">{{ activeScene.icon }}</span>
              <span class="scene-name">当前场景: {{ activeScene.name }}</span>
              <UBadge v-if="manualMode" color="warning" variant="solid" size="sm" label="手动模式" />
            </div>
            <UButton v-if="manualMode" color="neutral" variant="outline" size="sm" label="切换自动" @click="clearOverride" />
          </div>
        </div>

        <!-- Form Section: Scenes Grid -->
        <div class="form-section" style="border-bottom: none;">
          <h3 class="form-section-title">可用场景</h3>
          <div class="scenes-grid">
            <div
              v-for="scene in scenes"
              :key="scene.id"
              :class="['scene-card', {
                active: activeScene?.id === scene.id,
                disabled: !scene.enabled
              }]"
            >
              <div class="scene-header">
                <div class="scene-title-row">
                  <div class="card-icon">{{ scene.icon }}</div>
                  <div>
                    <h4>
                      {{ scene.name }}
                      <UBadge v-if="scene.builtin" color="success" variant="subtle" size="sm" label="内置" class="title-badge" />
                    </h4>
                    <div class="scene-meta" v-if="scene.hotkey || (scene.app_rules && scene.app_rules.length > 0)">
                      <span v-if="scene.hotkey" class="meta-item">快捷键: {{ scene.hotkey }}</span>
                      <span v-if="scene.app_rules && scene.app_rules.length > 0" class="meta-item">{{ scene.app_rules.length }} 应用</span>
                    </div>
                  </div>
                </div>
                <div class="scene-actions">
                  <UButton color="primary" size="sm" label="切换" @click="switchToScene(scene)" />
                  <UButton v-if="!scene.builtin" color="neutral" variant="outline" size="sm" label="编辑" @click="editScene(scene)" />
                  <UButton
                    v-if="!scene.builtin"
                    color="error"
                    variant="ghost"
                    size="sm"
                    icon="i-lucide-trash-2"
                    square
                    aria-label="删除"
                    @click="deleteScene(scene)"
                  />
                </div>
              </div>

              <div class="scene-body">
                <p>{{ scene.prompt.length > 100 ? scene.prompt.substring(0, 100) + '...' : scene.prompt }}</p>
                <div v-if="scene.app_rules && Array.isArray(scene.app_rules) && scene.app_rules.length > 0" class="app-badges">
                  <UBadge v-for="app in scene.app_rules.slice(0, 3)" :key="app" color="primary" variant="subtle" size="sm" :label="app" />
                  <UBadge v-if="scene.app_rules.length > 3" color="primary" variant="subtle" size="sm" :label="`+${scene.app_rules.length - 3}`" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Add/Edit Dialog -->
    <UModal
      v-model:open="sceneDialogOpen"
      :title="showEditDialog ? '编辑场景' : '新建场景'"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div class="dialog-form">
          <div class="form-row">
            <UFormField label="场景名称" required class="grow-field">
              <UInput v-model="formData.name" placeholder="例如：VibeCoding 教程" class="w-full" />
            </UFormField>
            <UFormField label="图标" class="icon-field">
              <UInput v-model="formData.icon" placeholder="📚" :maxlength="2" class="w-full" />
            </UFormField>
          </div>

          <UFormField label="提示词模板" required help="提示词将作为 LLM 的场景指导，优先级高于内置场景">
            <UTextarea
              v-model="formData.prompt"
              :rows="8"
              placeholder="你是一位技术教程作者，专注于 VibeCoding 风格的教学内容创作..."
              class="w-full"
            />
          </UFormField>

          <UFormField label="快捷键（可选）" help="格式：<ctrl>+<shift>+1~9，留空则无快捷键" :error="hotkeyError || undefined">
            <UInput
              v-model="formData.hotkey"
              placeholder="<ctrl>+<shift>+1"
              class="w-full"
              @blur="validateHotkey"
            />
          </UFormField>

          <UFormField label="应用绑定（可选）" help="当检测到这些应用时自动切换到此场景，输入应用名按回车添加">
            <UInputTags
              v-model="formData.app_rules"
              placeholder="code.exe（按回车添加）"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" label="取消" @click="closeDialog" />
          <UButton color="primary" label="保存" @click="saveScene" />
        </div>
      </template>
    </UModal>

    <!-- Import Dialog -->
    <UModal v-model:open="showImportDialog" title="导入场景">
      <template #body>
        <div class="dialog-form">
          <UFormField label="JSON 数据">
            <UTextarea v-model="importData" :rows="10" placeholder='{"scenes": [{"name": "...", "prompt": "..."}]}' class="w-full" />
          </UFormField>
          <UCheckbox v-model="importMerge" label="合并模式（不清空现有场景）" />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" label="取消" @click="showImportDialog = false" />
          <UButton color="primary" label="导入" @click="importScenes" />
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

interface Scene {
  id: string
  name: string
  prompt: string
  icon: string
  hotkey: string
  app_rules: string[]
  enabled: boolean
  builtin: boolean
}

const scenes = ref<Scene[]>([])
const activeScene = ref<Scene | null>(null)
const manualMode = ref(false)

const showAddDialog = ref(false)
const showEditDialog = ref(false)
const showImportDialog = ref(false)

const formData = ref({
  id: '',
  name: '',
  prompt: '',
  icon: '💬',
  hotkey: '',
  app_rules: [] as string[],
})

const hotkeyError = ref('')

const importData = ref('')
const importMerge = ref(true)

const sceneDialogOpen = computed({
  get: () => showAddDialog.value || showEditDialog.value,
  set: (open: boolean) => { if (!open) closeDialog() },
})

const customCount = computed(() => scenes.value.filter(s => !s.builtin).length)

const loadScenes = async () => {
  try {
    const data = await api.get('/api/scenes')
    scenes.value = (data.scenes || []).map((scene: any) => ({
      ...scene,
      app_rules: scene.app_rules || []
    }))
  } catch (error) {
    scenes.value = []
    notify.error('加载场景失败')
    console.error(error)
  }
}

const loadActiveScene = async () => {
  try {
    const data = await api.get('/api/scenes/active')
    activeScene.value = data
  } catch (error: any) {
    console.log('No active scene or scene not set')
    activeScene.value = null
  }
}

const switchToScene = async (scene: Scene) => {
  try {
    await api.post(`/api/scenes/switch/${scene.id}`, { manual: true })
    notify.success(`已切换到: ${scene.name}`)
    activeScene.value = scene
    manualMode.value = true
  } catch (error) {
    notify.error('切换失败')
    console.error(error)
  }
}

const clearOverride = async () => {
  try {
    await api.post('/api/scenes/clear-override')
    notify.success('已切换为自动检测模式')
    manualMode.value = false
    await loadActiveScene()
  } catch (error) {
    notify.error('操作失败')
    console.error(error)
  }
}

const editScene = (scene: Scene) => {
  formData.value = { ...scene }
  showEditDialog.value = true
}

const validateHotkey = async () => {
  if (!formData.value.hotkey) {
    hotkeyError.value = ''
    return
  }

  try {
    const data = await api.post('/api/scenes/validate-hotkey', {
      hotkey: formData.value.hotkey,
      scene_id: formData.value.id
    })
    
    if (!data.valid) {
      hotkeyError.value = data.message
    } else {
      hotkeyError.value = ''
    }
  } catch (error) {
    console.error('Hotkey validation error:', error)
  }
}

const saveScene = async () => {
  if (!formData.value.name || !formData.value.prompt) {
    notify.warning('请填写场景名称和提示词')
    return
  }

  if (hotkeyError.value) {
    notify.warning('请解决快捷键冲突')
    return
  }

  try {
    const isEdit = !!formData.value.id
    
    if (isEdit) {
      await api.put(`/api/scenes/${formData.value.id}`, formData.value)
      notify.success('场景已更新')
    } else {
      await api.post('/api/scenes', formData.value)
      notify.success('场景已创建')
    }
    
    closeDialog()
    await loadScenes()
  } catch (error: any) {
    const message = error?.response?.data?.detail || error?.message || '保存失败'
    notify.error(message)
    console.error('保存场景错误:', error)
  }
}

const deleteScene = async (scene: Scene) => {
  if (!await confirm({ title: '删除场景', message: `确定删除场景「${scene.name}」？`, confirmText: '删除', danger: true })) return

  try {
    await api.del(`/api/scenes/${scene.id}`)
    notify.success('场景已删除')
    await loadScenes()
  } catch (error: any) {
    const message = error?.response?.data?.detail || error?.message || '删除失败'
    notify.error(message)
    console.error('删除场景错误:', error)
  }
}

const exportScenes = async () => {
  try {
    const data = await api.get('/api/scenes/export/json?include_builtin=false')
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'voicetype-scenes.json'
    a.click()
    URL.revokeObjectURL(url)
    
    notify.success('场景已导出')
  } catch (error) {
    notify.error('导出失败')
    console.error(error)
  }
}

const importScenes = async () => {
  try {
    const data = JSON.parse(importData.value)
    
    const result = await api.post('/api/scenes/import', {
      scenes: data.scenes,
      merge: importMerge.value,
    })
    
    notify.success(`已导入 ${result.imported} 个场景`)
    showImportDialog.value = false
    importData.value = ''
    await loadScenes()
  } catch (error) {
    notify.error('导入失败：格式错误')
    console.error(error)
  }
}

const closeDialog = () => {
  showAddDialog.value = false
  showEditDialog.value = false
  hotkeyError.value = ''
  formData.value = {
    id: '',
    name: '',
    prompt: '',
    icon: '💬',
    hotkey: '',
    app_rules: [],
  }
}

onMounted(() => {
  loadScenes()
  loadActiveScene()
})
</script>

<style scoped>
.scene-manager {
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

.stat-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-xs) var(--space-md);
  background: var(--bg-secondary);
  border-radius: var(--radius-small);
}

.stat-label {
  font-size: var(--font-sm);
  color: var(--text-secondary);
}

.stat-value {
  font-size: var(--font-base);
  font-weight: var(--font-bold);
  color: var(--primary-color);
}

.actions-group {
  display: flex;
  gap: var(--space-sm);
}

.active-scene-section {
  border-bottom: 1px solid var(--border-light);
}

.active-scene-banner {
  padding: var(--space-md);
  background: var(--accent-tint-strong);
  border: 1px solid var(--primary-color);
  border-left: 4px solid var(--primary-color);
  border-radius: var(--radius-small);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.banner-content {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

.scene-icon {
  font-size: 24px;
}

.scene-name {
  font-size: var(--font-base);
  font-weight: var(--font-semibold);
  color: var(--text-primary);
}

.scenes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--space-md);
}

.scene-card {
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  padding: var(--space-md);
  transition: all var(--duration-fast);
}

.scene-card:hover {
  box-shadow: var(--shadow-light);
}

.scene-card.active {
  border-color: var(--primary-color);
  background: var(--accent-tint-strong);
}

.scene-card.disabled {
  opacity: 0.5;
}

.scene-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: var(--space-sm);
  padding-bottom: var(--space-sm);
  border-bottom: 1px solid var(--border-light);
}

.scene-title-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  flex: 1;
}

.card-icon {
  font-size: 24px;
  line-height: 1;
}

.scene-title-row h4 {
  font-size: var(--font-base);
  font-weight: var(--font-semibold);
  color: var(--text-primary);
  margin: 0 0 4px 0;
}

.scene-meta {
  display: flex;
  gap: var(--space-sm);
  flex-wrap: wrap;
}

.meta-item {
  font-size: var(--font-xs);
  color: var(--text-secondary);
}

.scene-actions {
  display: flex;
  gap: var(--space-xs);
  flex-shrink: 0;
}

.scene-body {
  font-size: var(--font-sm);
  color: var(--text-secondary);
  line-height: 1.5;
}

.title-badge {
  margin-left: var(--space-xs);
  vertical-align: middle;
}

.app-badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
  margin-top: var(--space-sm);
}

.dialog-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.form-row {
  display: flex;
  gap: var(--space-md);
}

.grow-field {
  flex: 1;
}

.icon-field {
  width: 100px;
}


@media (max-width: 900px) {
  .stats-actions-row {
    flex-direction: column;
    align-items: stretch;
  }
  .scenes-grid {
    grid-template-columns: 1fr;
  }
}
</style>

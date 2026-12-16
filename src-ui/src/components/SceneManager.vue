<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <div class="vt-page">
    <div class="vt-page-head">
      <div>
        <h1 class="vt-title">场景</h1>
        <p class="vt-subtitle">不同应用里用不同的整理方式<template v-if="scenes.length"> · 共 {{ scenes.length }} 个，自定义 {{ customCount }} 个</template></p>
      </div>
      <div class="head-actions">
        <UDropdownMenu :items="moreItems" :content="{ align: 'end' }">
          <UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="更多" />
        </UDropdownMenu>
        <UButton color="primary" icon="i-lucide-plus" @click="openNew">新建场景</UButton>
      </div>
    </div>

    <!-- 当前状态：手动指定时可恢复自动 / Current scene; manual override can be cleared -->
    <div v-if="activeScene" class="status-line">
      <span class="status-dot" />
      <span>正在使用「{{ activeScene.name }}」</span>
      <template v-if="manualMode">
        <span class="vt-meta">· 已手动指定</span>
        <UButton color="neutral" variant="link" size="xs" class="status-link" @click="clearOverride">恢复自动切换</UButton>
      </template>
      <span v-else class="vt-meta">· 按当前应用自动切换</span>
    </div>

    <div v-if="scenes.length === 0" class="vt-list">
      <div class="vt-empty">
        <UIcon name="i-lucide-layers" class="vt-empty-icon" />
        <div>还没有场景</div>
        <UButton color="neutral" variant="outline" size="sm" class="mt-3" @click="openNew">新建场景</UButton>
      </div>
    </div>

    <div v-else class="vt-list">
      <div
        v-for="scene in scenes"
        :key="scene.id"
        :class="['vt-row', 'vt-row-hover', { 'is-disabled': !scene.enabled }]"
        @click="editScene(scene)"
      >
        <div class="scene-icon" :style="tileStyle(scene)"><UIcon v-if="iconOf(scene)" :name="iconOf(scene)!" class="size-4" /><span v-else>{{ scene.name.slice(0, 1) }}</span></div>
        <div class="vt-row-main">
          <div class="vt-row-title scene-title">
            <span class="truncate">{{ scene.name }}</span>
            <span v-if="activeScene?.id === scene.id" class="active-dot" title="正在使用" />
            <UBadge v-if="scene.builtin" color="success" variant="soft" size="sm">内置</UBadge>
          </div>
          <div class="vt-row-desc one-line">{{ summary(scene) }}</div>
        </div>

        <div v-if="scene.app_rules.length > 0" class="app-chips">
          <span v-for="app in scene.app_rules.slice(0, 3)" :key="app" class="app-chip">{{ app }}</span>
          <span v-if="scene.app_rules.length > 3" class="app-chip">+{{ scene.app_rules.length - 3 }}</span>
        </div>
        <span v-if="scene.hotkey" class="vt-kbd">{{ formatHotkey(scene.hotkey) }}</span>

        <div @click.stop>
          <UDropdownMenu :items="rowItems(scene)" :content="{ align: 'end' }">
            <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-ellipsis" aria-label="操作" />
          </UDropdownMenu>
        </div>
      </div>
    </div>

    <!-- Add/Edit Dialog: 分组照 Superwhisper 模式编辑页 / grouped like Superwhisper's mode editor -->
    <UModal
      v-model:open="sceneDialogOpen"
      :title="dialogTitle"
      :description="readonly ? '内置场景不能修改，可以照着它新建一个' : undefined"
      :ui="{ content: 'sm:max-w-xl' }"
    >
      <template #body>
        <div class="editor">
          <div class="vt-section-head">基本</div>
          <div class="vt-list">
            <div class="vt-row">
              <div class="vt-row-main">
                <div class="vt-row-title">名称</div>
              </div>
              <UInput v-model="formData.name" placeholder="例如：写周报" :disabled="readonly" class="name-input" />
            </div>
            <div v-if="!readonly" class="vt-row">
              <div class="vt-row-main">
                <div class="vt-row-title">图标</div>
              </div>
              <div class="icon-picks">
                <button
                  v-for="ic in ICON_CHOICES" :key="ic" type="button"
                  :class="['icon-pick', { on: formData.icon === ic }]" :aria-label="ic"
                  @click="formData.icon = ic"
                ><UIcon :name="ic" class="size-4" /></button>
              </div>
            </div>
          </div>

          <div class="vt-section-head">怎么整理</div>
          <div class="vt-list">
            <div class="vt-row block-row">
              <div class="vt-row-desc">告诉 AI 在这个场景里怎么整理你说的话。</div>
              <UTextarea
                v-model="formData.prompt"
                :rows="7"
                autoresize
                :maxrows="14"
                :disabled="readonly"
                placeholder="例如：整理成简洁的周报条目，保留数字和人名，去掉口头语。"
                class="w-full"
              />
            </div>
          </div>

          <div class="vt-section-head">在哪些应用自动使用</div>
          <div class="vt-list">
            <div class="vt-row block-row">
              <div class="vt-row-desc">在这些应用里说话时自动切到这个场景，输入程序名后按回车。</div>
              <UInputTags
                v-model="formData.app_rules"
                placeholder="例如 code.exe"
                :disabled="readonly"
                class="w-full"
              />
            </div>
          </div>

          <button type="button" class="advanced-toggle" @click="showAdvanced = !showAdvanced">
            <UIcon :name="showAdvanced ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-4" />
            高级
          </button>
          <div v-if="showAdvanced" class="vt-list">
            <div class="vt-row">
              <div class="vt-row-main">
                <div class="vt-row-title">快捷键</div>
                <div class="vt-row-desc">按下即切到这个场景，格式如 &lt;ctrl&gt;+&lt;shift&gt;+1</div>
                <div v-if="hotkeyError" class="field-error">{{ hotkeyError }}</div>
              </div>
              <UInput
                v-model="formData.hotkey"
                placeholder="不设置"
                :disabled="readonly"
                :color="hotkeyError ? 'error' : undefined"
                :highlight="!!hotkeyError"
                class="hotkey-input"
                @blur="validateHotkey"
              />
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full items-center gap-2">
          <UButton
            v-if="editingScene"
            color="neutral"
            variant="ghost"
            :disabled="activeScene?.id === editingScene.id && manualMode"
            @click="switchToScene(editingScene)"
          >
            设为当前
          </UButton>
          <div class="flex-1" />
          <template v-if="readonly">
            <UButton color="neutral" variant="outline" @click="closeDialog">关闭</UButton>
          </template>
          <template v-else>
            <UButton color="neutral" variant="outline" @click="closeDialog">取消</UButton>
            <UButton color="primary" @click="saveScene">保存</UButton>
          </template>
        </div>
      </template>
    </UModal>

    <!-- Import Dialog -->
    <UModal v-model:open="showImportDialog" title="导入场景" description="粘贴之前导出的场景文件内容">
      <template #body>
        <div class="editor">
          <UTextarea v-model="importData" :rows="10" placeholder='{"scenes": [{"name": "...", "prompt": "..."}]}' class="w-full" />
          <UCheckbox v-model="importMerge" label="保留现有场景，只追加" />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" @click="showImportDialog = false">取消</UButton>
          <UButton color="primary" @click="importScenes">导入</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
// 内置场景用线条图标，自定义场景用名字首字（不显示数据里的 emoji）
// Built-in scenes get line icons, custom ones their first character; data emoji are not shown.
const SCENE_ICONS: Record<string, string> = {
  general: 'i-lucide-file-text', code: 'i-lucide-code-xml', document: 'i-lucide-notebook-pen',
  terminal: 'i-lucide-square-terminal', email: 'i-lucide-mail', chat: 'i-lucide-message-circle',
  translate_to_en: 'i-lucide-languages',
}

// 自定义场景可选的图标 / icons a custom scene can pick
const ICON_CHOICES = [
  'i-lucide-message-circle', 'i-lucide-mail', 'i-lucide-file-text', 'i-lucide-code-xml', 'i-lucide-square-terminal',
  'i-lucide-languages', 'i-lucide-briefcase', 'i-lucide-pen-line', 'i-lucide-presentation', 'i-lucide-list-checks',
  'i-lucide-graduation-cap', 'i-lucide-heart',
]
// 场景身份色：每个场景一个固定色相，图标底块用它的浅底，便于一眼认出 / identity hues so scenes are told apart at a glance
const SCENE_HUES: Record<string, string> = {
  code: '#0a84ff', document: '#ff9500', terminal: '#5e5ce6', email: '#af52de', chat: '#34c759',
  translate_to_en: '#30b0c7', general: '#8e8e93',
}
const HUE_CYCLE = ['#0a84ff', '#ff9500', '#af52de', '#34c759', '#30b0c7', '#ff2d55', '#5e5ce6']
function hueOf(scene: { id: string }) {
  if (SCENE_HUES[scene.id]) return SCENE_HUES[scene.id]
  let h = 0
  for (const ch of scene.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return HUE_CYCLE[h % HUE_CYCLE.length]
}
function tileStyle(scene: { id: string }) {
  const c = hueOf(scene)
  return { color: c, background: `color-mix(in srgb, ${c} 14%, transparent)` }
}
// 自己选的图标优先，其次内置线条图标；数据里的 emoji 不显示 / chosen icon first, then built-in; data emoji are ignored
function iconOf(scene: { id: string; icon?: string }) {
  if (scene.icon?.startsWith('i-')) return scene.icon
  return SCENE_ICONS[scene.id]
}

import { ref, computed, onMounted } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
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
const customCount = computed(() => scenes.value.filter(x => !x.builtin).length)
const activeScene = ref<Scene | null>(null)
const manualMode = ref(false)

const showAddDialog = ref(false)
const showEditDialog = ref(false)
const showImportDialog = ref(false)
const showAdvanced = ref(false)
// 正在查看/编辑的场景；内置场景只读（与原来一致：内置不提供编辑）
// Scene opened in the editor; built-in scenes open read-only (they were never editable).
const editingScene = ref<Scene | null>(null)
const readonly = computed(() => !!editingScene.value?.builtin)

const formData = ref({
  id: '',
  name: '',
  prompt: '',
  icon: 'i-lucide-message-circle',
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

const dialogTitle = computed(() => {
  if (!showEditDialog.value) return '新建场景'
  return readonly.value ? formData.value.name : '编辑场景'
})

const moreItems: DropdownMenuItem[] = [
  { label: '导入场景', icon: 'i-lucide-upload', onSelect: () => { showImportDialog.value = true } },
  { label: '导出自定义场景', icon: 'i-lucide-download', onSelect: () => { exportScenes() } },
]

const rowItems = (scene: Scene): DropdownMenuItem[][] => {
  const groups: DropdownMenuItem[][] = [[
    { label: '设为当前', icon: 'i-lucide-check', onSelect: () => { switchToScene(scene) } },
    { label: scene.builtin ? '查看' : '编辑', icon: 'i-lucide-pencil', onSelect: () => editScene(scene) },
  ]]
  if (!scene.builtin) {
    groups.push([{ label: '删除', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => { deleteScene(scene) } }])
  }
  return groups
}

// 场景没有单独的描述字段，取提示词第一行作为一句话说明
// Scenes have no description field; use the first line of the prompt.
const summary = (scene: Scene) => {
  // 去掉开头【…】一类给模型看的标记 / Drop leading 【…】 markers meant for the model
  const line = (scene.prompt || '').split('\n').map(l => l.replace(/^【[^】]*】\s*/, '').trim()).find(Boolean)
  return line || '没有填写整理方式'
}

const formatHotkey = (hotkey: string) =>
  hotkey.replace(/[<>]/g, '').split('+').map(k => k.charAt(0).toUpperCase() + k.slice(1)).join(' + ')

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

const openNew = () => {
  editingScene.value = null
  showAdvanced.value = false
  showAddDialog.value = true
}

const editScene = (scene: Scene) => {
  editingScene.value = scene
  formData.value = { ...scene, app_rules: [...scene.app_rules] }
  showAdvanced.value = !!scene.hotkey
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
    showAdvanced.value = true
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
  editingScene.value = null
  hotkeyError.value = ''
  formData.value = {
    id: '',
    name: '',
    prompt: '',
    icon: 'i-lucide-message-circle',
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
.head-actions { display: flex; align-items: center; gap: 8px; }

.status-line {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  margin: -4px 0 14px; font-size: 13px; color: var(--label-secondary);
}
.status-dot, .active-dot {
  width: 7px; height: 7px; border-radius: 50%; background: var(--green); flex-shrink: 0;
}
.status-link { padding-left: 2px; padding-right: 2px; }

.scene-icon {
  width: 32px; height: 32px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  border-radius: 8px; background: var(--bg-fill); font-size: 14px; font-weight: 600; line-height: 1; color: var(--label-secondary);
}
.scene-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.one-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.is-disabled { opacity: 0.5; }

.app-chips { display: flex; gap: 4px; flex-shrink: 0; max-width: 40%; overflow: hidden; }
.app-chip {
  padding: 2px 8px; border-radius: 6px; background: var(--accent-tint);
  font-size: 12px; color: var(--accent); white-space: nowrap;
  max-width: 120px; overflow: hidden; text-overflow: ellipsis;
}

.editor { display: flex; flex-direction: column; gap: 10px; }
.editor .vt-section-head { margin: 10px 0 0; }
.editor .vt-section-head:first-child { margin-top: 0; }
.block-row { flex-direction: column; align-items: stretch; gap: 8px; }
.name-input { width: 220px; }
.icon-picks { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; max-width: 300px; }
.icon-pick {
  width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  color: var(--label-secondary); background: transparent; border: 1px solid transparent; cursor: pointer;
}
.icon-pick:hover { background: var(--bg-fill); }
.icon-pick.on { color: var(--accent); background: var(--accent-tint); border-color: var(--accent); }
.hotkey-input { width: 200px; }
.field-error { font-size: 12px; color: var(--red); margin-top: 4px; }

.advanced-toggle {
  display: inline-flex; align-items: center; gap: 4px; align-self: flex-start;
  margin-top: 8px; padding: 2px 0; background: none; border: 0; cursor: pointer;
  font-size: 13px; font-weight: 600; color: var(--label-secondary);
}
.advanced-toggle:hover { color: var(--label); }
</style>

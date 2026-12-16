<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0

  设置弹窗：照 Typeless 的设置——左侧分组，右侧"标题 + 一句说明 + 控件"的行，改了即存。
  Settings dialog modelled on Typeless: grouped list on the left, "title + one line + control"
  rows on the right, every change saves itself (useSettings).
-->
<template>
  <UModal v-model:open="open" :content="{ onOpenAutoFocus: (e: Event) => e.preventDefault() }" :ui="{ content: 'sm:max-w-[860px] h-[600px] overflow-hidden', body: 'p-0 sm:p-0' }" title="设置" description="VoiceType 设置">
    <template #content>
      <div class="dlg">
        <nav class="dlg-nav">
          <div class="dlg-nav-title">设置</div>
          <button
            v-for="s in sections" :key="s.id"
            :class="['dlg-nav-item', { active: section === s.id }]"
            @click="section = s.id"
          >
            <UIcon :name="s.icon" class="size-4" />{{ s.label }}
          </button>
          <div class="dlg-nav-foot">
            <span v-if="saving" class="vt-meta">正在保存…</span>
            <span v-else-if="loaded" class="vt-meta">改动会自动保存</span>
          </div>
        </nav>

        <div class="dlg-body">
          <UButton class="dlg-close" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="关闭" @click="open = false" />
          <h2 class="dlg-title">{{ sections.find(s => s.id === section)?.label }}</h2>

          <!-- 通用 -->
          <template v-if="section === 'general'">
                        <div class="vt-list">
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">按应用自动切换场景</div>
                  <div class="vt-row-desc">在终端、聊天、邮件里自动换成对应的整理方式。</div>
                </div>
                <USwitch v-model="config.auto_scene_enabled" />
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">打开就开始听写</div>
                  <div class="vt-row-desc">启动 VoiceType 后直接进入录音。</div>
                </div>
                <USwitch v-model="config.auto_start_asr" />
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">外观</div>
                  <div class="vt-row-desc">浅色、深色，或跟随系统。</div>
                </div>
                <USelect v-model="colorMode" :items="colorModeItems" class="w-40" />
              </div>
            </div>
          </template>

          <!-- 快捷键 -->
          <template v-if="section === 'shortcuts'">
            <div class="vt-section-head"><UIcon name="i-lucide-keyboard" class="size-4" />快捷键</div>
            <div class="vt-list">
              <div v-for="h in hotkeys" :key="h.key" class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">{{ h.title }}</div>
                  <div class="vt-row-desc">{{ h.desc }}</div>
                </div>
                <button
                  :class="['keys', { recording: recordingKey === h.key }]"
                  @click="startRecord(h.key)"
                  @keydown.prevent="onRecordKey($event, h.key)"
                  @blur="recordingKey = null"
                >
                  <template v-if="recordingKey === h.key"><span class="vt-meta">按下新的组合键…</span></template>
                  <template v-else>
                    <span v-for="(p, i) in hotkeyParts(config[h.key])" :key="i" class="vt-kbd">{{ p }}</span>
                  </template>
                </button>
              </div>
            </div>

            <div class="vt-section-head"><UIcon name="i-lucide-audio-lines" class="size-4" />语音唤醒</div>
            <div class="vt-list">
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">说唤醒词开始听写</div>
                  <div class="vt-row-desc">在本机后台听唤醒词，不联网，不用按键。</div>
                </div>
                <USwitch v-model="config.sherpa_kws_enabled" />
              </div>
              <div v-if="config.sherpa_kws_enabled" class="vt-row block-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">唤醒词</div>
                  <div class="vt-row-desc">每行一个，2 到 5 个字，别用日常常说的词。</div>
                  <UTextarea :model-value="keywordsText" :rows="3" autoresize class="w-full mt-2" @update:model-value="onKeywords" />
                </div>
              </div>
            </div>
          </template>

          <!-- 语音识别 -->
          <template v-if="section === 'asr'">
                        <div class="vt-list">
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">识别引擎</div>
                  <div class="vt-row-desc">{{ providerDesc }}</div>
                </div>
                <USelect :model-value="config.asr_provider" :items="asrProviderItems" class="w-52" @update:model-value="setProvider" />
              </div>
              <template v-if="config.asr_provider !== 'sherpa'">
                <div class="vt-row">
                  <div class="vt-row-main">
                    <div class="vt-row-title">{{ config.asr_provider === 'tencent' ? 'SecretId' : 'API Key' }}</div>
                    <div class="vt-row-desc">{{ config.asr_provider === 'tencent' ? '在腾讯云控制台获取。' : '阿里云百炼的 Key，空着就用下面 AI 整理的 Key。' }}</div>
                  </div>
                  <UInput v-model="config.asr_api_key" :type="shownKeys.asr_api_key ? 'text' : 'password'" class="w-64" placeholder="粘贴到这里" :ui="{ trailing: 'pe-1' }">
                  <template #trailing>
                    <UButton color="neutral" variant="link" size="sm" :icon="shownKeys.asr_api_key ? 'i-lucide-eye-off' : 'i-lucide-eye'" :aria-label="shownKeys.asr_api_key ? '隐藏' : '显示'" @click="shownKeys.asr_api_key = !shownKeys.asr_api_key" />
                  </template>
                </UInput>
                </div>
                <div v-if="config.asr_provider === 'tencent'" class="vt-row">
                  <div class="vt-row-main">
                    <div class="vt-row-title">SecretKey</div>
                    <div class="vt-row-desc">和 SecretId 成对，在同一个页面。</div>
                  </div>
                  <UInput v-model="config.asr_secret_key" :type="shownKeys.asr_secret_key ? 'text' : 'password'" class="w-64" placeholder="粘贴到这里" :ui="{ trailing: 'pe-1' }">
                  <template #trailing>
                    <UButton color="neutral" variant="link" size="sm" :icon="shownKeys.asr_secret_key ? 'i-lucide-eye-off' : 'i-lucide-eye'" :aria-label="shownKeys.asr_secret_key ? '隐藏' : '显示'" @click="shownKeys.asr_secret_key = !shownKeys.asr_secret_key" />
                  </template>
                </UInput>
                </div>
                <div class="vt-row">
                  <div class="vt-row-main">
                    <div class="vt-row-title">识别模型</div>
                    <div class="vt-row-desc">中英混说选带"中英"的。</div>
                  </div>
                  <USelect v-model="config.asr_model" :items="asrModelItems" class="w-64" />
                </div>
              </template>
            </div>

            <UCollapsible class="mt-6">
              <UButton color="neutral" variant="link" trailing-icon="i-lucide-chevron-down" class="px-0">高级</UButton>
              <template #content>
                <div class="vt-list mt-2">
                  <div class="vt-row">
                    <div class="vt-row-main">
                      <div class="vt-row-title">停顿多久算说完</div>
                      <div class="vt-row-desc">说话常停顿就调长一点，单位毫秒，推荐 800 到 1500。</div>
                    </div>
                    <UInputNumber v-model="config.asr_max_silence_ms" :min="300" :max="3000" :step="100" class="w-36" />
                  </div>
                  <div class="vt-row">
                    <div class="vt-row-main">
                      <div class="vt-row-title">收音灵敏度 <span class="vt-meta">{{ config.asr_vad_threshold }}</span></div>
                      <div class="vt-row-desc">环境吵就调高，声音小收不到就调低。</div>
                    </div>
                    <USlider v-model="config.asr_vad_threshold" :min="0.3" :max="0.8" :step="0.05" class="w-40" />
                  </div>
                </div>
              </template>
            </UCollapsible>
          </template>

          <!-- AI 整理 -->
          <template v-if="section === 'llm'">
                        <div class="vt-list">
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">API Key</div>
                  <div class="vt-row-desc">用来去口头禅、加标点、改写；任何 OpenAI 兼容服务都行。</div>
                </div>
                <UInput v-model="config.llm_api_key" :type="shownKeys.llm_api_key ? 'text' : 'password'" class="w-64" placeholder="sk-..." :ui="{ trailing: 'pe-1' }">
                  <template #trailing>
                    <UButton color="neutral" variant="link" size="sm" :icon="shownKeys.llm_api_key ? 'i-lucide-eye-off' : 'i-lucide-eye'" :aria-label="shownKeys.llm_api_key ? '隐藏' : '显示'" @click="shownKeys.llm_api_key = !shownKeys.llm_api_key" />
                  </template>
                </UInput>
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">模型</div>
                  <div class="vt-row-desc">推荐 qwen-turbo，快且便宜。</div>
                </div>
                <UInput v-model="config.llm_model" class="w-64" placeholder="qwen-turbo" />
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">接口地址</div>
                  <div class="vt-row-desc">服务商给的 Base URL。</div>
                </div>
                <UInput v-model="config.llm_base_url" class="w-64" />
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">检查连接</div>
                  <div class="vt-row-desc">{{ testMessage || '用上面的设置发一句话试试。' }}</div>
                </div>
                <UButton color="neutral" variant="outline" :loading="testing" @click="onTest">检查</UButton>
              </div>
            </div>

            <UCollapsible class="mt-6">
              <UButton color="neutral" variant="link" trailing-icon="i-lucide-chevron-down" class="px-0">高级</UButton>
              <template #content>
                <div class="vt-list mt-2">
                  <div class="vt-row">
                    <div class="vt-row-main">
                      <div class="vt-row-title">改写自由度</div>
                      <div class="vt-row-desc">越低越贴近原话，越高越会自己发挥。</div>
                    </div>
                    <UInputNumber v-model="config.llm_temperature" :min="0" :max="1" :step="0.1" class="w-36" />
                  </div>
                </div>
              </template>
            </UCollapsible>
          </template>

          <!-- 声纹 -->
          <template v-if="section === 'voiceprint'">
            <VoiceprintManager />
          </template>

          <!-- 关于 -->
          <template v-if="section === 'about'">
                        <div class="vt-list">
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">VoiceType</div>
                  <div class="vt-row-desc">版本 {{ version || '—' }}，开源，按 AGPL-3.0 发布。</div>
                </div>
                <UButton color="neutral" variant="outline" trailing-icon="i-lucide-arrow-up-right" @click="openUrl('https://github.com/tmwgsicp/voicetype/releases')">更新记录</UButton>
              </div>
              <div class="vt-row">
                <div class="vt-row-main">
                  <div class="vt-row-title">问题反馈</div>
                  <div class="vt-row-desc">在 GitHub 提问题或建议。</div>
                </div>
                <UButton color="neutral" variant="outline" trailing-icon="i-lucide-arrow-up-right" @click="openUrl('https://github.com/tmwgsicp/voicetype/issues')">去反馈</UButton>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { getThemePref, setThemePref, type ThemePref } from '../utils/theme'
import { useApi } from '../composables/useApi'
import { useFeedback } from '../composables/useFeedback'
import { useSettings, hotkeyParts, hotkeyFromEvent } from '../composables/useSettings'
import VoiceprintManager from './VoiceprintManager.vue'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ initialSection?: string }>()

const api = useApi()
const { notify } = useFeedback()
const { config, loaded, saving, load } = useSettings()

const sections = [
  { id: 'general', label: '通用', icon: 'i-lucide-settings' },
  { id: 'shortcuts', label: '快捷键与唤醒', icon: 'i-lucide-keyboard' },
  { id: 'asr', label: '语音识别', icon: 'i-lucide-mic' },
  { id: 'llm', label: 'AI 整理', icon: 'i-lucide-sparkles' },
  { id: 'voiceprint', label: '声纹', icon: 'i-lucide-fingerprint' },
  { id: 'about', label: '关于', icon: 'i-lucide-info' },
]
const section = ref('general')
watch(open, v => { if (v) section.value = props.initialSection || section.value }, { immediate: true })

const colorMode = ref<ThemePref>(getThemePref())
watch(colorMode, v => setThemePref(v))
const colorModeItems = [
  { label: '跟随系统', value: 'auto' },
  { label: '浅色', value: 'light' },
  { label: '深色', value: 'dark' },
]

type HotkeyField = 'hotkey' | 'edit_hotkey' | 'reply_hotkey'
const hotkeys: { key: HotkeyField; title: string; desc: string }[] = [
  { key: 'hotkey', title: '听写', desc: '按一下开始，再按一下结束，文字打到光标处。' },
  { key: 'edit_hotkey', title: '改写选中文字', desc: '选中文字后按，弹出翻译、润色、精简等动作。' },
  { key: 'reply_hotkey', title: '帮我回复', desc: '选中对方的消息后按，用中文说想法，生成地道英文回复。' },
]
// 密钥框可点眼睛看一眼刚粘贴的内容 / the eye button reveals a pasted key
const shownKeys = reactive({ asr_api_key: false, asr_secret_key: false, llm_api_key: false })
const recordingKey = ref<HotkeyField | null>(null)
function startRecord(key: HotkeyField) { recordingKey.value = key }
function onRecordKey(e: KeyboardEvent, key: HotkeyField) {
  if (recordingKey.value !== key) return
  if (e.key === 'Escape') { recordingKey.value = null; return }
  const combo = hotkeyFromEvent(e)
  if (!combo) return
  const taken = hotkeys.find(h => h.key !== key && config[h.key] === combo)
  if (taken) { notify.warning(`这个组合键已经给「${taken.title}」用了`); return }
  config[key] = combo
  recordingKey.value = null
}

const keywordsText = ref('')
watch(() => config.sherpa_keywords, v => { keywordsText.value = (v || []).join('\n') }, { immediate: true })
function onKeywords(v: string) {
  keywordsText.value = v
  config.sherpa_keywords = v.split('\n').map(k => k.trim()).filter(Boolean)
}

const asrProviderItems = [
  { label: '本机识别（免费、离线）', value: 'sherpa' },
  { label: '阿里云（更准，需 Key）', value: 'aliyun' },
  { label: '腾讯云（每月免费 5 小时）', value: 'tencent' },
]
const providerDesc = computed(() => ({
  sherpa: '在这台电脑上识别，不联网，声音不出本机。',
  aliyun: '云端识别，专有名词更准，按用量计费。',
  tencent: '云端识别，每月前 5 小时免费。',
} as Record<string, string>)[config.asr_provider] || '')
const asrModelItems = computed(() => config.asr_provider === 'tencent'
  ? [
      { label: '中英混说（推荐）', value: '16k_zh_en' },
      { label: '只说中文', value: '16k_zh' },
      { label: '只说英文', value: '16k_en' },
    ]
  : [{ label: 'Qwen3-ASR Flash（推荐）', value: 'qwen3-asr-flash-realtime' }])

function setProvider(value: string) {
  config.asr_provider = value
  if (value === 'sherpa') config.asr_model = 'sherpa-local'
  else if (value === 'tencent') {
    if (!(config.asr_model || '').startsWith('16k_')) config.asr_model = '16k_zh_en'
  } else {
    if (!(config.asr_model || '').startsWith('qwen')) config.asr_model = 'qwen3-asr-flash-realtime'
    // 阿里云 ASR 与 AI 整理共用一个 Key / Aliyun ASR shares the LLM's DashScope key
    if (!config.asr_api_key && config.llm_api_key) config.asr_api_key = config.llm_api_key
  }
}

const testing = ref(false)
const testMessage = ref('')
async function onTest() {
  testing.value = true
  testMessage.value = ''
  try {
    const r = await api.post('/api/config/test', {})
    if (r.llm?.status === 'ok') testMessage.value = `连接正常，模型 ${r.llm.model}。`
    else testMessage.value = `没连上：${r.llm?.message || '没拿到结果'}`
  } catch (e: any) {
    testMessage.value = `没连上：${e?.message || '后台没响应'}`
  } finally {
    testing.value = false
  }
}

const version = ref('')
async function openUrl(url: string) {
  try {
    const { open } = await import('@tauri-apps/plugin-shell')
    await open(url)
  } catch {
    window.open(url, '_blank')
  }
}

onMounted(async () => {
  load()
  try {
    const { getVersion } = await import('@tauri-apps/api/app')
    version.value = await getVersion()
  } catch {}
})
</script>

<style scoped>
.dlg { display: flex; height: 600px; }
.dlg-nav {
  width: 200px; flex-shrink: 0; padding: 16px 10px; display: flex; flex-direction: column; gap: 2px;
  background: var(--bg-content); border-right: 1px solid var(--separator);
}
.dlg-nav-title { font-size: 13px; font-weight: 600; color: var(--label-secondary); padding: 4px 10px 10px; }
.dlg-nav-item {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px;
  font-size: 13.5px; color: var(--label); text-align: left; transition: background 120ms;
}
.dlg-nav-item:hover { background: var(--bg-fill); }
.dlg-nav-item:focus { outline: none; }
.dlg-nav-item:focus-visible { box-shadow: 0 0 0 2px var(--accent-tint); }
.dlg-title { font-size: 20px; font-weight: 700; margin: 2px 0 18px; }
.dlg-nav-item.active { background: var(--bg-fill-hover); font-weight: 500; }
.dlg-nav-foot { margin-top: auto; padding: 0 10px; }
.dlg-body { flex: 1; min-width: 0; overflow-y: auto; padding: 24px 28px 32px; position: relative; }
.dlg-close { position: absolute; top: 12px; right: 12px; }
.block-row { align-items: flex-start; }
.keys {
  display: inline-flex; gap: 4px; align-items: center; padding: 4px 6px; border-radius: 8px;
  border: 1px solid transparent; min-height: 32px; cursor: pointer; transition: border-color 120ms, background 120ms;
}
.keys:hover { background: var(--bg-fill); }
.keys.recording { border-color: var(--accent); background: var(--accent-tint); }
</style>

<!--
  Copyright (C) 2026 VoiceType Contributors
  Licensed under AGPL-3.0
-->
<template>
  <div class="voiceprint-manager">
    <div class="vt-list">
      <div class="vt-row">
        <div class="vt-row-main">
          <div class="vt-row-title">声纹验证</div>
          <div class="vt-row-desc">只听你的声音，旁人说话和背景杂音不会被打出来。</div>
          <div v-if="enabled && voiceprints.length === 0" class="row-warn">
            <UIcon name="i-lucide-triangle-alert" class="size-3.5" />
            还没有录入声纹，录入后才会生效
          </div>
        </div>
        <USwitch v-model="enabled" aria-label="声纹验证" @change="toggleEnabled" />
      </div>
    </div>

    <div class="vt-section-head">已录入的声纹</div>
    <div class="vt-list">
      <div v-if="voiceprints.length === 0" class="vt-row">
        <div class="vt-row-main">
          <div class="vt-row-title">还没有声纹</div>
          <div class="vt-row-desc">朗读 {{ totalRounds }} 句话，每句几秒，用来认出你的声音。</div>
        </div>
        <UButton color="primary" @click="openEnroll()">录入声纹</UButton>
      </div>

      <template v-else>
        <div v-for="vp in voiceprints" :key="vp.speaker_id" class="vt-row">
          <UIcon name="i-lucide-audio-lines" class="vp-icon" />
          <div class="vt-row-main">
            <div class="vt-row-title">{{ vp.speaker_id }}</div>
            <div class="vt-row-desc">
              已录入{{ vp.enrollment_rounds ? ` ${vp.enrollment_rounds} 轮` : '' }}，{{ enabled ? '正在生效' : '验证未开启' }}
            </div>
          </div>
          <UButton color="neutral" variant="outline" size="sm" @click="openEnroll(vp.speaker_id)">补录</UButton>
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-trash-2"
            square
            aria-label="删除"
            title="删除"
            @click="deleteVoiceprint(vp.speaker_id)"
          />
        </div>
        <div class="vt-row vt-row-hover add-row" @click="openEnroll()">
          <UIcon name="i-lucide-plus" class="size-4" />
          <span>录入另一个声纹</span>
        </div>
      </template>
    </div>

    <template v-if="voiceprints.length > 0">
      <div class="vt-section-head">验证严格程度</div>
      <div class="vt-list">
        <div v-for="vp in voiceprints" :key="vp.speaker_id" class="vt-row block-row">
          <div class="slider-head">
            <div class="vt-row-main">
              <div class="vt-row-title">{{ voiceprints.length > 1 ? vp.speaker_id : '严格程度' }}</div>
              <div class="vt-row-desc">越高越不容易被别人触发，但本人也可能被拒。</div>
            </div>
            <span class="vt-meta">{{ strictnessLabel(vp.threshold) }} · {{ vp.threshold.toFixed(2) }}</span>
          </div>
          <USlider
            v-model="vp.threshold"
            :min="0.4"
            :max="0.8"
            :step="0.05"
            @change="updateThreshold(vp.speaker_id, vp.threshold)"
          />
          <div class="slider-scale">
            <span>宽松</span>
            <span>严格</span>
          </div>
        </div>
      </div>

      <button type="button" class="details-toggle" @click="showDetails = !showDetails">
        <UIcon :name="showDetails ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-4" />
        技术细节
      </button>
      <div v-if="showDetails" class="details">
        <div v-for="vp in voiceprints" :key="vp.speaker_id">
          {{ vp.speaker_id }}：{{ vp.provider }} · {{ vp.embedding_size }} 维特征
        </div>
        <div>推荐 0.40-0.45；0.50 以上容易误拒本人，口音或嗓音变化时也会被拒。</div>
      </div>
    </template>

    <!-- Enrollment Dialog -->
    <UModal
      v-model:open="showEnrollDialog"
      title="录入声纹"
      :description="enrollStep === 0 ? `朗读 ${totalRounds} 句话，每句 3-5 秒，请在安静的地方进行。` : undefined"
      :dismissible="false"
      @after:leave="resetEnrollDialog"
    >
      <template #body>
      <!-- Step 0: Input Speaker ID -->
      <div v-if="enrollStep === 0" class="enroll-content">
        <UFormField label="名字" help="用来区分不同的人，例如你的名字">
          <UInput
            v-model="enrollData.speaker_id"
            placeholder="例如：user1"
            :maxlength="32"
            class="w-full"
          />
        </UFormField>

        <div class="round-steps">
          <span
            v-for="n in totalRounds"
            :key="n"
            :class="['round-step', { done: n < enrollRound, current: n === enrollRound }]"
          >
            第 {{ n }} 句
          </span>
        </div>
      </div>

      <!-- Step 1: Recording -->
      <div v-if="enrollStep === 1" class="enroll-content center">
        <div class="vt-meta">第 {{ enrollRound }} / {{ totalRounds }} 句</div>
        <div class="suggested-text">{{ suggestedText }}</div>

        <div class="recording-pulse"></div>
        <div class="recording-time">{{ recordingTime }}s / 5s</div>
        <div class="vt-row-desc">正在录音，请清晰朗读上面这句话</div>
      </div>

      <!-- Step 2: Processing -->
      <div v-if="enrollStep === 2" class="enroll-content center">
        <UIcon name="i-lucide-loader-circle" class="size-8 animate-spin state-icon" />
        <div class="state-text">正在处理...</div>
      </div>

      <!-- Step 3: Success -->
      <div v-if="enrollStep === 3" class="enroll-content center">
        <UIcon name="i-lucide-circle-check" class="size-10 text-success" />
        <div class="state-text">声纹已录入</div>
      </div>

      </template>

      <template #footer>
        <div v-if="enrollStep === 0" class="dialog-btn-row">
          <UButton color="neutral" variant="outline" @click="showEnrollDialog = false">取消</UButton>
          <UButton color="primary" :disabled="!enrollData.speaker_id.trim()" @click="startRecording">
            {{ enrollRound === 1 ? '开始录音' : `继续第 ${enrollRound} 句` }}
          </UButton>
        </div>
        <div v-if="enrollStep === 1" class="dialog-btn-row">
          <UButton color="error" variant="soft" @click="stopRecording">停止录音</UButton>
        </div>
        <div v-if="enrollStep === 3" class="dialog-btn-row">
          <UButton color="primary" @click="resetEnrollDialog">完成</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useFeedback } from '../composables/useFeedback'
import { useApi } from '../composables/useApi'

const api = useApi()
const { notify, confirm } = useFeedback()

const enabled = ref(false)
const threshold = ref(0.40)
const voiceprints = ref<any[]>([])
const showEnrollDialog = ref(false)
const showDetails = ref(false)
const enrollStep = ref(0)
const enrollRound = ref(1)
const totalRounds = 3
const isRecording = ref(false)
const recordingTime = ref(0)
const enrollData = ref({ speaker_id: '', audioBlob: null as Blob | null })

const suggestedTexts = [
  '今天天气真不错，我正在测试语音输入系统。',
  '这是第二轮声纹录入，请保持自然语速。',
  '最后一轮了，感谢您的耐心配合。'
]
const suggestedText = ref(suggestedTexts[0])

let recordingTimer: ReturnType<typeof setInterval> | null = null
let audioContext: AudioContext | null = null
let mediaStream: MediaStream | null = null
let audioProcessor: ScriptProcessorNode | null = null
let audioBuffers: Float32Array[] = []

const strictnessLabel = (value: number) => {
  if (value < 0.5) return '宽松'
  if (value < 0.7) return '适中'
  return '严格'
}

// 补录时带上已有名字：后端按同名追加轮次，不会覆盖
// Re-enrolling under an existing name appends rounds on the backend instead of replacing.
const openEnroll = (speakerId = '') => {
  enrollData.value = { speaker_id: speakerId, audioBlob: null }
  showEnrollDialog.value = true
}

const toggleEnabled = async () => {
  try {
    await api.post('/api/voiceprint/settings/enable', {
      enabled: enabled.value,
      threshold: threshold.value,
      provider: 'local'
    })
    notify.success(enabled.value ? '声纹识别已启用' : '声纹识别已禁用')
  } catch (error: any) {
    const errorMsg = error?.response?.data?.detail || error?.message || '设置失败'
    notify.error(errorMsg)
    enabled.value = !enabled.value
  }
}

const loadVoiceprints = async () => {
  try {
    const data = await api.get('/api/voiceprint/list')
    voiceprints.value = data.voiceprints || []
  } catch (error) {
    voiceprints.value = []
    console.error('Failed to load voiceprints:', error)
  }
}

const startRecording = async () => {
  try {
    enrollStep.value = 1
    isRecording.value = true
    recordingTime.value = 0
    audioBuffers = []

    audioContext = new AudioContext({ sampleRate: 16000 })
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const source = audioContext.createMediaStreamSource(mediaStream)

    audioProcessor = audioContext.createScriptProcessor(4096, 1, 1)

    audioProcessor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0)
      audioBuffers.push(new Float32Array(inputData))
    }

    source.connect(audioProcessor)
    audioProcessor.connect(audioContext.destination)

    recordingTimer = setInterval(() => {
      recordingTime.value++
      if (recordingTime.value >= 5) {
        stopRecording()
      }
    }, 1000)
  } catch (error) {
    notify.error('无法访问麦克风')
    enrollStep.value = 0
  }
}

const stopRecording = () => {
  if (recordingTimer) {
    clearInterval(recordingTimer)
    recordingTimer = null
  }

  if (audioProcessor) {
    audioProcessor.disconnect()
    audioProcessor = null
  }

  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop())
    mediaStream = null
  }

  if (audioContext) {
    audioContext.close()
    audioContext = null
  }

  isRecording.value = false

  if (audioBuffers.length > 0) {
    enrollData.value.audioBlob = createWavBlob(audioBuffers, 16000)
    processEnrollment()
  } else {
    notify.error('录音数据为空')
    enrollStep.value = 0
  }
}

const createWavBlob = (buffers: Float32Array[], sampleRate: number): Blob => {
  const totalLength = buffers.reduce((sum, buf) => sum + buf.length, 0)
  const pcmData = new Int16Array(totalLength)
  let offset = 0
  for (const buf of buffers) {
    for (let i = 0; i < buf.length; i++) {
      pcmData[offset++] = Math.max(-1, Math.min(1, buf[i])) * 0x7FFF
    }
  }

  const wavHeader = new ArrayBuffer(44)
  const view = new DataView(wavHeader)
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + pcmData.byteLength, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, pcmData.byteLength, true)

  return new Blob([wavHeader, pcmData.buffer], { type: 'audio/wav' })
}

const processEnrollment = async () => {
  enrollStep.value = 2
  try {
    if (!enrollData.value.audioBlob) {
      throw new Error('录音数据为空')
    }
    const audioBuffer = await enrollData.value.audioBlob.arrayBuffer()
    const uint8Array = new Uint8Array(audioBuffer)
    let audio_base64 = ''
    const chunkSize = 8192
    for (let i = 0; i < uint8Array.length; i += chunkSize) {
      const chunk = uint8Array.subarray(i, Math.min(i + chunkSize, uint8Array.length))
      audio_base64 += String.fromCharCode.apply(null, Array.from(chunk))
    }
    audio_base64 = btoa(audio_base64)
    const response = await api.post('/api/voiceprint/enroll', {
      speaker_id: enrollData.value.speaker_id,
      audio_base64: audio_base64,
    })

    if (enrollRound.value < totalRounds) {
      enrollRound.value++
      suggestedText.value = suggestedTexts[Math.min(enrollRound.value - 1, suggestedTexts.length - 1)]
      notify.success(`第${enrollRound.value - 1}轮完成，继续第${enrollRound.value}轮`)
      enrollStep.value = 0
      recordingTime.value = 0
      audioBuffers = []
    } else {
      enrollStep.value = 3
      await loadVoiceprints()
      notify.success(`声纹注册完成！共${totalRounds}轮`)
    }
  } catch (error: any) {
    const errorMsg = error?.detail || error?.message || '注册失败'
    notify.error(errorMsg)
    showEnrollDialog.value = false
    enrollStep.value = 0
    enrollRound.value = 1
    enrollData.value = { speaker_id: '', audioBlob: null }
  }
}

const resetEnrollDialog = () => {
  showEnrollDialog.value = false
  enrollStep.value = 0
  enrollRound.value = 1
  suggestedText.value = suggestedTexts[0]
  isRecording.value = false
  enrollData.value = { speaker_id: '', audioBlob: null }

  if (recordingTimer) {
    clearInterval(recordingTimer)
    recordingTimer = null
  }
}

const updateThreshold = async (speakerId: string, threshold: number) => {
  try {
    await api.post(`/api/voiceprint/${speakerId}/threshold`, { threshold })
    notify.success('阈值已更新')
    await loadVoiceprints()
  } catch (error) {
    notify.error('更新失败')
  }
}

const deleteVoiceprint = async (speakerId: string) => {
  if (!await confirm({ title: '删除声纹', message: `确定删除声纹「${speakerId}」？`, confirmText: '删除', danger: true })) return
  try {
    await api.del(`/api/voiceprint/${speakerId}`)
    notify.success('已删除')
    await loadVoiceprints()
  } catch {
    notify.error('删除失败')
  }
}

onMounted(async () => {
  await loadVoiceprints()
  try {
    const settings = await api.get('/api/voiceprint/settings')
    enabled.value = settings.enabled || false
    threshold.value = settings.threshold || 0.5
  } catch (error) {
    console.error('Failed to load voiceprint settings:', error)
  }
})

// 监听阈值变化，自动保存
watch(threshold, async (newValue) => {
  if (!enabled.value) return  // 仅在启用时保存

  try {
    await api.post('/api/voiceprint/settings/enable', {
      enabled: enabled.value,
      threshold: newValue,
      provider: 'local'
    })
  } catch (error: any) {
    console.error('Failed to update threshold:', error)
  }
})

</script>

<style scoped>
.dialog-btn-row { display: flex; justify-content: flex-end; gap: 8px; width: 100%; }

.row-warn {
  display: flex; align-items: center; gap: 4px; margin-top: 6px;
  font-size: 12px; color: var(--orange);
}

.vp-icon { width: 18px; height: 18px; color: var(--label-secondary); flex-shrink: 0; }

.add-row { gap: 8px; font-size: 13px; color: var(--label-secondary); }
.add-row:hover { color: var(--label); }

.block-row { flex-direction: column; align-items: stretch; gap: 10px; }
.slider-head { display: flex; align-items: flex-start; gap: 16px; }
.slider-scale {
  display: flex; justify-content: space-between;
  font-size: 11.5px; color: var(--label-tertiary); margin-top: -4px;
}

.details-toggle {
  display: inline-flex; align-items: center; gap: 4px; margin-top: 16px;
  padding: 2px 0; background: none; border: 0; cursor: pointer;
  font-size: 13px; font-weight: 600; color: var(--label-secondary);
}
.details-toggle:hover { color: var(--label); }
.details {
  margin-top: 6px; padding-left: 20px;
  font-size: 12px; line-height: 1.7; color: var(--label-tertiary);
}

/* Enrollment Dialog */
.enroll-content { padding: 4px 0; display: flex; flex-direction: column; gap: 16px; }
.enroll-content.center { align-items: center; text-align: center; gap: 12px; padding: 16px 0; }

.round-steps { display: flex; gap: 8px; }
.round-step {
  flex: 1; text-align: center; padding: 6px 0; border-radius: 8px;
  background: var(--bg-fill); font-size: 12px; color: var(--label-tertiary);
}
.round-step.current { color: var(--label); font-weight: 600; }
.round-step.done { color: var(--label-secondary); text-decoration: line-through; }

.suggested-text {
  width: 100%; padding: 14px 16px; border-radius: 10px; background: var(--bg-fill);
  font-size: 15px; font-weight: 500; line-height: 1.6; color: var(--label);
}

.recording-pulse {
  width: 56px; height: 56px; margin-top: 8px;
  background: var(--red); border-radius: 50%;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.1); opacity: 0.8; }
}

.recording-time { font-size: 18px; font-weight: 600; color: var(--label); font-variant-numeric: tabular-nums; }
.state-icon { color: var(--label-secondary); }
.state-text { font-size: 14px; color: var(--label); }
</style>

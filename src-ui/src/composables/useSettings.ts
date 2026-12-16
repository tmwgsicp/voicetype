/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 *
 * 全局配置状态：首页、设置弹窗共用一份，改动自动保存（照 Typeless/Wispr，没有"保存"按钮）。
 * Shared config state for the home page and the settings dialog. Changes save themselves,
 * as in Typeless and Wispr; only changed fields are sent, so the backend only hot-reloads
 * what actually changed (a hotkey edit does not restart ASR, and so on).
 */
import { reactive, ref, watch } from 'vue'
import { emit } from '@tauri-apps/api/event'
import { useApi } from './useApi'
import { useFeedback } from './useFeedback'
import { loadConfigWithMigration } from '../utils/configMigration'

const config = reactive({
  asr_provider: 'sherpa',
  asr_api_key: '',
  asr_secret_key: '',
  asr_model: 'sherpa-local',
  asr_max_silence_ms: 1200,
  asr_vad_threshold: 0.5,
  sherpa_kws_enabled: false,
  sherpa_keywords: ['小明同学', '你好语音'] as string[],
  llm_api_key: '',
  llm_base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  llm_model: 'qwen-turbo',
  llm_temperature: 0.3,
  hotkey: '<f9>',
  edit_hotkey: '<f8>',
  reply_hotkey: '<f7>',
  auto_start_asr: false,
  auto_scene_enabled: true,
})

type Config = typeof config
const loaded = ref(false)
const saving = ref(false)
let snapshot: Record<string, string> = {}
let timer: number | null = null
let loading: Promise<void> | null = null

function serialize(key: keyof Config) {
  return JSON.stringify(config[key])
}

function takeSnapshot() {
  snapshot = {}
  for (const k of Object.keys(config) as (keyof Config)[]) snapshot[k] = serialize(k)
}

export function useSettings() {
  const api = useApi()
  const { notify } = useFeedback()

  async function save() {
    const changes: Record<string, any> = {}
    for (const k of Object.keys(config) as (keyof Config)[]) {
      if (serialize(k) !== snapshot[k]) changes[k] = config[k]
    }
    if (!Object.keys(changes).length) return
    saving.value = true
    try {
      await api.saveConfig(changes)
      takeSnapshot()
      // 通知悬浮条等其他窗口（快捷键提示要跟着变）/ tell other windows, e.g. the floating bar's hotkey label
      emit('config-saved', changes).catch(() => {})
    } catch (e: any) {
      notify.error('设置没保存上：' + (e?.message || '后台没响应，稍后再试'))
    } finally {
      saving.value = false
    }
  }

  // 输入框连续打字时合并成一次保存 / debounce so typing in a field saves once
  function scheduleSave(delay = 700) {
    if (!loaded.value) return
    if (timer) clearTimeout(timer)
    timer = window.setTimeout(save, delay)
  }

  function load() {
    if (loading) return loading
    loading = (async () => {
      // 后端启动要几秒（含模型预热），重试拉取，避免误报加载失败。
      // The backend takes a few seconds to start (model warm-up); retry before giving up.
      let data: any = null
      for (let i = 0; i < 15 && !data; i++) {
        try { data = await api.getConfig() } catch { await new Promise(r => setTimeout(r, 600)) }
      }
      if (!data) {
        notify.warning('读取设置失败，先显示默认值')
        loading = null
        return
      }
      Object.assign(config, loadConfigWithMigration(config, data))
      takeSnapshot()
      loaded.value = true
      watch(config, () => scheduleSave(), { deep: true })
    })()
    return loading
  }

  return { config, loaded, saving, load, save, scheduleSave }
}

/** pynput 格式转按键名：'<ctrl>+<alt>+v' -> ['Ctrl', 'Alt', 'V'] */
export function hotkeyParts(hotkey: string): string[] {
  const names: Record<string, string> = {
    ctrl: 'Ctrl', ctrl_l: 'Ctrl', ctrl_r: 'Ctrl', alt: 'Alt', alt_l: 'Alt', alt_r: 'Alt', alt_gr: 'AltGr',
    shift: 'Shift', shift_l: 'Shift', shift_r: 'Shift', cmd: 'Win', cmd_l: 'Win', cmd_r: 'Win',
    space: 'Space', enter: 'Enter', tab: 'Tab', esc: 'Esc', caps_lock: 'CapsLock',
    up: '↑', down: '↓', left: '←', right: '→', page_up: 'PageUp', page_down: 'PageDown',
    backspace: 'Backspace', delete: 'Delete', home: 'Home', end: 'End', insert: 'Insert',
  }
  return (hotkey || '').split('+').filter(Boolean).map(p => {
    const k = p.replace(/^<|>$/g, '').toLowerCase()
    return names[k] || k.toUpperCase()
  })
}

/** 浏览器按键事件转 pynput 格式；只有修饰键时返回空 / KeyboardEvent -> pynput string, '' for a bare modifier */
export function hotkeyFromEvent(e: KeyboardEvent): string {
  const key = e.key
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return ''
  const parts: string[] = []
  if (e.ctrlKey) parts.push('<ctrl>')
  if (e.altKey) parts.push('<alt>')
  if (e.shiftKey) parts.push('<shift>')
  if (e.metaKey) parts.push('<cmd>')
  let main: string
  if (/^F\d{1,2}$/.test(key)) main = `<${key.toLowerCase()}>`
  else if (key === ' ') main = '<space>'
  else if (key.length === 1) main = key.toLowerCase()
  else {
    // 浏览器键名转 pynput 键名，否则 <arrowup> 之类会让热键监听启动失败
    // Browser key names to pynput's; pynput rejects names like <arrowup>
    const pynput: Record<string, string> = {
      arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right',
      pageup: 'page_up', pagedown: 'page_down', escape: 'esc', capslock: 'caps_lock',
    }
    const k = key.toLowerCase()
    main = `<${pynput[k] || k}>`
  }
  parts.push(main)
  return parts.join('+')
}

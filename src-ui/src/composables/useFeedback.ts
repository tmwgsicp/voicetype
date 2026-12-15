/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 *
 * 全应用统一的提示和确认：toast 用 Nuxt UI 的 useToast，确认框用 ConfirmDialog。
 * 必须在组件 setup 里调用一次，拿到的函数之后随处可用。
 * One way to tell the user something and to ask before a destructive step.
 */
import ConfirmDialog from '../components/ConfirmDialog.vue'

type Kind = 'success' | 'error' | 'warning' | 'info'
const ICON: Record<Kind, string> = {
  success: 'i-lucide-circle-check',
  error: 'i-lucide-circle-alert',
  warning: 'i-lucide-triangle-alert',
  info: 'i-lucide-info',
}

export function useFeedback() {
  const toast = useToast()
  const confirmModal = useOverlay().create(ConfirmDialog)

  const show = (color: Kind) => (title: string, description?: string) =>
    toast.add({ title, description, color, icon: ICON[color] })

  return {
    notify: { success: show('success'), error: show('error'), warning: show('warning'), info: show('info') },
    /** 返回 true 表示用户点了确认 */
    async confirm(opts: { title: string; message?: string; confirmText?: string; danger?: boolean }): Promise<boolean> {
      return Boolean(await confirmModal.open(opts))
    },
  }
}

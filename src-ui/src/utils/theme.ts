/**
 * Copyright (C) 2026 VoiceType Contributors
 * Licensed under AGPL-3.0
 *
 * 外观：跟随系统 / 浅色 / 深色。选择存在 localStorage，所有窗口共用，改了其他窗口也跟着变。
 * Appearance: system, light or dark. Stored in localStorage and shared by every window;
 * the storage event makes the other windows follow a change.
 */
export type ThemePref = 'auto' | 'light' | 'dark'
const KEY = 'vt-color-mode'
const mq = window.matchMedia('(prefers-color-scheme: dark)')

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'auto'
}

function apply() {
  const pref = getThemePref()
  const dark = pref === 'dark' || (pref === 'auto' && mq.matches)
  document.documentElement.classList.toggle('dark', dark)
}

export function setThemePref(pref: ThemePref) {
  localStorage.setItem(KEY, pref)
  apply()
}

export function initTheme() {
  apply()
  mq.addEventListener('change', apply)
  window.addEventListener('storage', (e) => { if (e.key === KEY) apply() })
}

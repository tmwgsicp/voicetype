# Copyright (C) 2026 VoiceType Contributors
# Licensed under AGPL-3.0

"""
macOS 辅助功能权限：没有它，全局快捷键和往别的窗口粘贴文字都不生效。
macOS Accessibility permission: without it neither the global hotkeys nor pasting into other apps work.
Other platforms need no such permission, so the check reports None there.
"""

from __future__ import annotations

import ctypes
import logging
import subprocess
import sys

logger = logging.getLogger(__name__)

_AX_SETTINGS_URL = "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"


def accessibility_trusted() -> bool | None:
    """True/False on macOS, None elsewhere (nothing to grant)."""
    if sys.platform != "darwin":
        return None
    try:
        lib = ctypes.cdll.LoadLibrary(
            "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices")
        lib.AXIsProcessTrusted.restype = ctypes.c_bool
        return bool(lib.AXIsProcessTrusted())
    except OSError as e:
        logger.warning(f"Accessibility check failed: {e}")
        return None


def request_accessibility() -> None:
    """
    让系统把 VoiceType 加进辅助功能列表并弹出提示，再打开对应设置页。
    Ask macOS to list VoiceType under Accessibility (with its own prompt), then open that settings pane.
    """
    if sys.platform != "darwin":
        return
    try:
        # pynput 在 macOS 上依赖 pyobjc，HIServices 随之打包
        # pynput needs pyobjc on macOS, so HIServices is bundled with it
        import HIServices
        HIServices.AXIsProcessTrustedWithOptions({HIServices.kAXTrustedCheckOptionPrompt: True})
    except Exception as e:
        logger.warning(f"Accessibility prompt unavailable, opening settings only: {e}")
    subprocess.run(["open", _AX_SETTINGS_URL], check=False)

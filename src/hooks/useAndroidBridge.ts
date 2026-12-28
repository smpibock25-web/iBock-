import { useCallback, useEffect, useState } from 'react';

export interface NativeActionResult {
  ok: boolean;
  message: string;
  nativeHandled: boolean;
  cursorX?: number;
  cursorY?: number;
}

export interface AndroidBridgeStatus {
  isNativeAndroid: boolean;
  accessibilityEnabled: boolean;
  overlayEnabled: boolean;
  cursorVisible: boolean;
  cursorX: number;
  cursorY: number;
  cursorStepPx: number;
}

interface NativeMouseLavaBridge {
  isAvailable?: () => boolean;
  getStatusJson?: () => string;
  executeAction?: (actionJson: string) => string;
  openAccessibilitySettings?: () => void;
  openOverlaySettings?: () => void;
}

declare global {
  interface Window {
    MouseLavaAndroidBridge?: NativeMouseLavaBridge;
  }
}

export function useAndroidBridge() {
  const [status, setStatus] = useState<AndroidBridgeStatus>({
    isNativeAndroid: false,
    accessibilityEnabled: false,
    overlayEnabled: false,
    cursorVisible: false,
    cursorX: 0,
    cursorY: 0,
    cursorStepPx: 140,
  });

  const refreshStatus = useCallback(() => {
    const bridge = typeof window !== 'undefined' ? window.MouseLavaAndroidBridge : undefined;
    if (!bridge?.isAvailable || !bridge.isAvailable()) {
      setStatus((prev) => ({
        ...prev,
        isNativeAndroid: false,
        accessibilityEnabled: false,
        overlayEnabled: false,
      }));
      return;
    }

    try {
      const raw = bridge.getStatusJson?.();
      if (!raw) {
        setStatus((prev) => ({ ...prev, isNativeAndroid: true }));
        return;
      }
      const parsed = JSON.parse(raw) as Partial<AndroidBridgeStatus>;
      setStatus({
        isNativeAndroid: true,
        accessibilityEnabled: Boolean(parsed.accessibilityEnabled),
        overlayEnabled: Boolean(parsed.overlayEnabled),
        cursorVisible: Boolean(parsed.cursorVisible),
        cursorX: Number(parsed.cursorX || 0),
        cursorY: Number(parsed.cursorY || 0),
        cursorStepPx: Number(parsed.cursorStepPx || 140),
      });
    } catch {
      setStatus((prev) => ({ ...prev, isNativeAndroid: true }));
    }
  }, []);

  useEffect(() => {
    refreshStatus();
    const timer = window.setInterval(refreshStatus, 4000);
    return () => window.clearInterval(timer);
  }, [refreshStatus]);

  const executeNativeAction = useCallback(
    (payload: {
      type:
        | 'open_app'
        | 'system_nav'
        | 'move_cursor'
        | 'click_cursor'
        | 'set_cursor_visible'
        | 'set_cursor_step'
        | 'click_text';
      target?: string;
      payload?: string;
    }): NativeActionResult => {
      const bridge = typeof window !== 'undefined' ? window.MouseLavaAndroidBridge : undefined;
      if (!bridge?.isAvailable || !bridge.isAvailable() || !bridge.executeAction) {
        return {
          ok: false,
          nativeHandled: false,
          message: 'أنت الآن داخل المتصفح وليس داخل تطبيق Android Kotlin.',
        };
      }

      try {
        const raw = bridge.executeAction(JSON.stringify(payload));
        const parsed = JSON.parse(raw) as {
          ok?: boolean;
          message?: string;
          cursorX?: number;
          cursorY?: number;
        };
        refreshStatus();
        return {
          ok: Boolean(parsed.ok),
          nativeHandled: true,
          message: parsed.message || (parsed.ok ? 'تم تنفيذ الأمر على الهاتف.' : 'تعذر تنفيذ الأمر.'),
          cursorX: parsed.cursorX,
          cursorY: parsed.cursorY,
        };
      } catch (err) {
        return {
          ok: false,
          nativeHandled: true,
          message: err instanceof Error ? err.message : 'صار خطأ بالاتصال بجسر Android.',
        };
      }
    },
    [refreshStatus]
  );

  const openAccessibilitySettings = useCallback(() => {
    window.MouseLavaAndroidBridge?.openAccessibilitySettings?.();
  }, []);

  const openOverlaySettings = useCallback(() => {
    window.MouseLavaAndroidBridge?.openOverlaySettings?.();
  }, []);

  return {
    status,
    refreshStatus,
    executeNativeAction,
    openAccessibilitySettings,
    openOverlaySettings,
  };
}

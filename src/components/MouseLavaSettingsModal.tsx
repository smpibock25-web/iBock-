import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  MousePointerClick,
  Power,
  Smartphone,
  X,
} from 'lucide-react';
import type { MouseLavaCursorSettings } from '../types';
import type { AndroidBridgeStatus } from '../hooks/useAndroidBridge';

interface MouseLavaSettingsModalProps {
  open: boolean;
  settings: MouseLavaCursorSettings;
  cursorX: number;
  cursorY: number;
  androidStatus: AndroidBridgeStatus;
  onClose: () => void;
  onUpdateSettings: (next: Partial<MouseLavaCursorSettings>) => void;
  onMove: (dir: 'up' | 'down' | 'left' | 'right' | 'center') => void;
  onTestClick: () => void;
  onOpenAccessibilitySettings: () => void;
}

const STEP_OPTIONS = [80, 140, 220];

export function MouseLavaSettingsModal({
  open,
  settings,
  cursorX,
  cursorY,
  androidStatus,
  onClose,
  onUpdateSettings,
  onMove,
  onTestClick,
  onOpenAccessibilitySettings,
}: MouseLavaSettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="إعدادات مؤشر Mouse Lava"
        className="w-full max-w-md space-y-5 rounded-2xl border border-[#FFDEBE]/15 bg-[#141210] p-5 text-[#F5EFEA]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#FFDEBE]/10 pb-3">
          <div>
            <h3 className="text-base font-bold text-[#F5EFEA]">إعدادات مؤشر Mouse Lava</h3>
            <p className="text-xs text-[#9C8F84]">
              تشغيل وإيقاف الماوس المرتبط بالشخصية وضبط حركة المؤشر
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#FFDEBE]/12 text-[#B8ABA0] hover:text-[#F5EFEA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Master ON / OFF Switch */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FFDEBE]/10 bg-[#0E0C0B] p-4">
          <div className="flex items-center gap-3">
            <Power
              className={`h-5 w-5 ${settings.enabled ? 'text-[#FFB020]' : 'text-[#6E635A]'}`}
            />
            <div>
              <div className="text-sm font-semibold text-[#F5EFEA]">
                {settings.enabled ? 'مؤشر الماوس مفعّل' : 'مؤشر الماوس متوقف'}
              </div>
              <div className="text-xs text-[#9C8F84] tabular-nums" dir="ltr">
                {cursorX}, {cursorY}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ enabled: !settings.enabled })}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              settings.enabled
                ? 'bg-[#D93814] text-[#FFF8F2] hover:bg-[#B82D0E]'
                : 'bg-[#FF5A1F] text-[#FFF8F2] hover:bg-[#E84D14]'
            }`}
          >
            {settings.enabled ? 'إيقاف الماوس' : 'تشغيل الماوس'}
          </button>
        </div>

        {/* Step Size & Coordinate Toggle */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#D5C9BF]">حجم خطوة الحركة</span>
            <div className="flex items-center gap-1.5">
              {STEP_OPTIONS.map((px) => (
                <button
                  key={px}
                  type="button"
                  onClick={() => onUpdateSettings({ stepPx: px })}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                    settings.stepPx === px
                      ? 'border-[#FF5A1F] bg-[#FF5A1F]/18 text-[#FFB020]'
                      : 'border-[#FFDEBE]/12 text-[#B8ABA0] hover:border-[#FFDEBE]/30'
                  }`}
                >
                  {px}px
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-xs text-[#D5C9BF]">
            <span>إظهار الإحداثيات بجانب المؤشر</span>
            <input
              type="checkbox"
              checked={settings.showCoords}
              onChange={(e) => onUpdateSettings({ showCoords: e.target.checked })}
              className="h-4 w-4 accent-[#FF5A1F]"
            />
          </label>
        </div>

        {/* Live Cursor D-Pad Test */}
        <div className="space-y-2 border-t border-[#FFDEBE]/10 pt-4">
          <div className="text-xs font-semibold text-[#D5C9BF]">تجربة تحريك وضغط المؤشر الآن</div>
          <div className="grid grid-cols-3 gap-2">
            <div />
            <button
              type="button"
              onClick={() => onMove('up')}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FFDEBE]/15 bg-[#1B1714] py-2 text-xs text-[#F5EFEA] hover:border-[#FF5A1F]"
            >
              <ArrowUp className="h-3.5 w-3.5" /> فوق
            </button>
            <div />
            <button
              type="button"
              onClick={() => onMove('right')}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FFDEBE]/15 bg-[#1B1714] py-2 text-xs text-[#F5EFEA] hover:border-[#FF5A1F]"
            >
              <ArrowRight className="h-3.5 w-3.5" /> يمين
            </button>
            <button
              type="button"
              onClick={() => onMove('center')}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FFDEBE]/15 bg-[#1B1714] py-2 text-xs text-[#FFB020] hover:border-[#FF5A1F]"
            >
              <Crosshair className="h-3.5 w-3.5" /> وسط
            </button>
            <button
              type="button"
              onClick={() => onMove('left')}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FFDEBE]/15 bg-[#1B1714] py-2 text-xs text-[#F5EFEA] hover:border-[#FF5A1F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> يسار
            </button>
            <div />
            <button
              type="button"
              onClick={() => onMove('down')}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FFDEBE]/15 bg-[#1B1714] py-2 text-xs text-[#F5EFEA] hover:border-[#FF5A1F]"
            >
              <ArrowDown className="h-3.5 w-3.5" /> تحت
            </button>
            <div />
          </div>
          <button
            type="button"
            onClick={onTestClick}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] py-2.5 text-xs font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14]"
          >
            <MousePointerClick className="h-4 w-4" />
            <span>تنفيذ ضغطة بمكان المؤشر الآن</span>
          </button>
        </div>

        {/* Native Android Bridge Status */}
        <div className="flex items-start justify-between gap-3 rounded-xl border border-[#FFDEBE]/10 bg-[#0E0C0B] p-3 text-xs text-[#B8ABA0]">
          <div className="flex items-start gap-2">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB020]" />
            <p className="leading-5">
              {androidStatus.isNativeAndroid
                ? androidStatus.accessibilityEnabled
                  ? 'مرتبط بنظام Android فعلياً — المؤشر يعمل فوق كل التطبيقات عبر AccessibilityService.'
                  : 'التطبيق يعمل على Android، فعّل صلاحية Mouse Lava داخل إعدادات إمكانية الوصول حتى يتحرك خارج التطبيق.'
                : 'أنت الآن بالمتصفح: المؤشر يتحرك داخل واجهة iBock AI. لتشغيله فوق يوتيوب وباقي التطبيقات افتح مشروع Android Kotlin من صفحة التطبيق والنماذج.'}
            </p>
          </div>
          {androidStatus.isNativeAndroid && !androidStatus.accessibilityEnabled && (
            <button
              type="button"
              onClick={onOpenAccessibilitySettings}
              className="shrink-0 rounded-lg bg-[#FF5A1F] px-2.5 py-1.5 text-[11px] font-semibold text-[#FFF8F2]"
            >
              تفعيل
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

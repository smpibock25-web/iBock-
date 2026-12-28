import { useState } from 'react';
import { Check, Cpu, Download, Info, Shield, Smartphone, Wifi, WifiOff } from 'lucide-react';
import type { ModelInfo } from '../types';

interface AppAndModelsPanelProps {
  models: ModelInfo[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  useCloudTts: boolean;
  onToggleCloudTts: (val: boolean) => void;
  ttsAvailable: boolean;
  pwaInstallable: boolean;
  pwaInstalled: boolean;
  isIOS: boolean;
  isOnline: boolean;
  onInstallPwa: () => Promise<boolean>;
}

export function AppAndModelsPanel({
  models,
  selectedModelId,
  onSelectModel,
  useCloudTts,
  onToggleCloudTts,
  ttsAvailable,
  pwaInstallable,
  pwaInstalled,
  isIOS,
  isOnline,
  onInstallPwa,
}: AppAndModelsPanelProps) {
  const [showIosGuide, setShowIosGuide] = useState(false);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-12 px-4 py-8 md:px-6">
      {/* Android / PWA Official App Center */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-[#F5EFEA] md:text-3xl">
              Mouse Lava خارج التطبيق — مشروع Android Kotlin أصلي
            </h2>
            <p className="text-sm leading-7 text-[#B8ABA0]">
              جهزنالك مشروع Android Studio حقيقي بلغة <strong>Kotlin</strong> يحتفظ بنفس واجهة iBock AI وشخصية <strong>Mouse Lava المربوطة بالروبوت البركاني</strong> داخل التطبيق، ويضيف جسراً فعلياً (<code dir="ltr" className="font-mono text-[#FFB020]">MouseLavaAndroidBridge</code>) لتنفيذ أوامرك خارج التطبيق على الهاتف: فتح <strong>YouTube</strong> و<strong>الإعدادات</strong>، الرجوع، تحريك مؤشر ماوس حقيقي فوق الشاشة، والضغط في مكانه بعد موافقتك.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pwaInstalled ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#FFB020]/30 bg-[#1B1612] px-5 py-3 text-sm font-semibold text-[#FFB020]">
                <Check className="h-4 w-4" />
                <span>التطبيق مثبّت الآن كـ PWA</span>
              </div>
            ) : pwaInstallable ? (
              <button
                type="button"
                data-ml-label="تثبيت تطبيق iBock AI"
                data-ml-id="ml-install-pwa"
                onClick={onInstallPwa}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF5A1F] px-6 py-3 text-sm font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14]"
              >
                <Smartphone className="h-4 w-4" />
                <span>تثبيت كـ PWA (سريع)</span>
              </button>
            ) : isIOS ? (
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF5A1F] px-6 py-3 text-sm font-semibold text-[#FFF8F2] transition hover:bg-[#E84D14]"
              >
                <Smartphone className="h-4 w-4" />
                <span>طريقة التثبيت على iPhone / iPad</span>
              </button>
            ) : null}

            <a
              href="/api/android-starter"
              download="iBock-AI-Mouse-Lava-Android-Native.zip"
              data-ml-label="تحميل مشروع أندرويد Kotlin الكامل للنافذة العائمة"
              data-ml-id="ml-download-android-starter"
              className="inline-flex items-center gap-2 rounded-xl border border-[#FF5A1F]/45 bg-[#1B1410] px-5 py-3 text-sm font-semibold text-[#FFB020] transition hover:bg-[#261A14]"
            >
              <Download className="h-4 w-4" />
              <span>تحميل مشروع Android Kotlin الكامل (ZIP)</span>
            </a>

            <a
              href="/privacy.html"
              data-ml-label="سياسة الخصوصية وحماية الأطفال"
              className="inline-flex items-center gap-2 rounded-xl border border-[#FFDEBE]/15 bg-[#141210] px-5 py-3 text-sm font-medium text-[#E5DCD3] transition hover:border-[#FFB020]/50 hover:text-[#FFB020]"
            >
              <Shield className="h-4 w-4 text-[#FFB020]" />
              <span>سياسة الخصوصية وحماية الأطفال</span>
            </a>
          </div>

          {/* Native Kotlin components included inside the ZIP */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#FFDEBE]/10 pt-4 text-xs text-[#C5B8AC] sm:grid-cols-2">
            <div>
              <strong className="font-mono text-[#F5EFEA]" dir="ltr">MouseLavaBridge.kt</strong>
              <p className="mt-0.5 text-[#9C8F84]">جسر <code dir="ltr">@JavascriptInterface</code> يربط واجهة iBock AI مباشرة بتنفيذ أوامر الهاتف (فتح يوتيوب، الإعدادات، رجوع، تحريك المؤشر، ضغط بموافقتك).</p>
            </div>
            <div>
              <strong className="font-mono text-[#F5EFEA]" dir="ltr">MouseLavaAccessibilityService.kt</strong>
              <p className="mt-0.5 text-[#9C8F84]">يرسم مؤشر ماوس بركاني حقيقي (<code dir="ltr">TYPE_ACCESSIBILITY_OVERLAY</code>) وينفّذ الرجوع والضغط عبر <code dir="ltr">dispatchGesture</code>.</p>
            </div>
            <div>
              <strong className="font-mono text-[#F5EFEA]" dir="ltr">AppLauncher.kt</strong>
              <p className="mt-0.5 text-[#9C8F84]">فتح التطبيقات الحقيقية مثل YouTube وSettings وWhatsApp وInstagram وTelegram وChrome والكاميرا.</p>
            </div>
            <div>
              <strong className="font-mono text-[#F5EFEA]" dir="ltr">MainActivity.kt</strong>
              <p className="mt-0.5 text-[#9C8F84]">يحمّل نفس تطبيق iBock AI داخل WebView مع صلاحية المايك وأزرار تفعيل إمكانية الوصول وإظهار الماوس.</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[#FFDEBE]/10 bg-[#141210] p-4 text-xs leading-6 text-[#B8ABA0]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB020]" />
            <p>
              <strong className="text-[#F5EFEA]">شفافية الاختبار على هاتف حقيقي:</strong> بيئة التطوير الحالية هي بيئة ويب/سيرفر ولا تحتوي على Android SDK أو هاتف أندرويد متصل، لذلك لم أقم بتشغيل APK أو اختباره على جهاز فعلي هنا. كل ملفات Kotlin والصلاحيات جاهزة داخل ملف الـ ZIP لتفتحه في <strong>Android Studio</strong> وتثبته وتختبره مباشرة على هاتفك مع دليل الخطوات العربي.
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#FFDEBE]/12 bg-[#141210] lg:col-span-5">
          <img
            src="/src/assets/images/mouse_lava_showcase_1798480490782.jpg"
            alt="شخصية Mouse Lava داخل تطبيق iBock AI"
            referrerPolicy="no-referrer"
            className="h-64 w-full object-cover lg:h-full"
          />
        </div>
      </section>

      {/* Real AI Models Registry */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-[#F5EFEA]">ربط نماذج الذكاء الاصطناعي</h3>
            <p className="mt-1 text-sm text-[#B8ABA0]">
              اختر النموذج الفعّال لـ Mouse Lava. جميع المفاتيح السرية تُدار على السيرفر فقط عبر متغيرات البيئة (<code dir="ltr" className="font-mono text-[#FFB020]">.env</code> أو لوحة Secrets) ولا تُحفظ أبداً في المتصفح.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#B8ABA0]">
            {isOnline ? (
              <>
                <Wifi className="h-4 w-4 text-[#FFB020]" />
                <span>متصل بالإنترنت</span>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-[#FF5A1F]" />
                <span>وضع عدم الاتصال</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {models.map((m) => {
            const isSelected = m.id === selectedModelId;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!m.available}
                onClick={() => m.available && onSelectModel(m.id)}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 text-right transition ${
                  isSelected
                    ? 'border-[#FF5A1F] bg-[#1A1410]'
                    : m.available
                    ? 'border-[#FFDEBE]/12 bg-[#141210] hover:border-[#FFDEBE]/30'
                    : 'cursor-not-allowed border-[#FFDEBE]/8 bg-[#110F0D] opacity-75'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Cpu className={`h-4 w-4 ${isSelected ? 'text-[#FF5A1F]' : 'text-[#9C8F84]'}`} />
                    <span className="text-xs text-[#B8ABA0]">
                      {m.tier === 'local' ? 'محلي مجاني' : m.tier === 'paid' ? 'مدفوع' : 'يدعم المجاني'}
                      {' · '}
                      <strong className={m.available ? 'text-[#FFB020]' : 'text-[#8C7F74]'}>
                        {m.available ? 'متاح' : 'يحتاج إعداد'}
                      </strong>
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[#F5EFEA]">{m.label}</h4>
                  <p className="text-xs leading-6 text-[#B8ABA0]">{m.description}</p>
                </div>

                <div className="border-t border-[#FFDEBE]/8 pt-3 text-xs text-[#9C8F84]">
                  {isSelected ? (
                    <span className="font-semibold text-[#FF5A1F]">النموذج المفعّل حالياً</span>
                  ) : (
                    <span>
                      {m.note}{' '}
                      {!m.available && (
                        <code dir="ltr" className="font-mono text-[#FFB020]">
                          {m.envVarName}
                        </code>
                      )}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Voice TTS preference */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FFDEBE]/10 bg-[#141210] p-5">
          <div>
            <h4 className="text-sm font-bold text-[#F5EFEA]">محرك نطق Mouse Lava الصوتي</h4>
            <p className="mt-1 text-xs text-[#B8ABA0]">
              {ttsAvailable
                ? 'يمكنك استخدام صوت Gemini TTS الطبيعي باللهجة العربية/العراقية، أو الاعتماد على نطق المتصفح السريع.'
                : 'صوت المتصفح العربي (Web Speech Synthesis) مفعّل تلقائياً حالياً.'}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-3 text-xs font-medium text-[#F5EFEA]">
            <input
              type="checkbox"
              checked={useCloudTts}
              disabled={!ttsAvailable}
              onChange={(e) => onToggleCloudTts(e.target.checked)}
              className="h-4 w-4 accent-[#FF5A1F]"
            />
            <span>استخدام Gemini TTS</span>
          </label>
        </div>
      </section>

      {/* Honest Scope Matrix */}
      <section className="space-y-4">
        <h3 className="text-xl font-bold text-[#F5EFEA]">شنو يشتغل فعلياً الآن وشنو يحتاج تطبيق أصلي؟</h3>
        <div className="overflow-x-auto rounded-2xl border border-[#FFDEBE]/10 bg-[#141210]">
          <table className="w-full min-w-[600px] text-right text-sm">
            <thead className="border-b border-[#FFDEBE]/10 text-xs text-[#9C8F84]">
              <tr>
                <th className="px-5 py-3 font-medium">الميزة</th>
                <th className="px-5 py-3 font-medium">الحالة الفعلية</th>
                <th className="px-5 py-3 font-medium">التوضيح</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFDEBE]/8 text-xs text-[#D5C9BF]">
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">ذكاء اصطناعي باللهجة العراقية</td>
                <td className="px-5 py-3.5 text-[#FFB020]">شغّال فعلياً</td>
                <td className="px-5 py-3.5">متصل بـ Gemini على السيرفر مع إمكانية ربط OpenAI / OpenRouter / Anthropic / Ollama.</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">شخصية Mouse Lava المربوطة بالروبوت</td>
                <td className="px-5 py-3.5 text-[#FFB020]">شغّال فعلياً</td>
                <td className="px-5 py-3.5">ماوس بركاني ثلاثي الأبعاد بعيون متوهجة مربوط برابطة طاقة بروبوت بازلتي مساعد يتابع المؤشر ويتفاعل مع الصوت.</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">المايك ← نص قابل للتعديل ← إرسال</td>
                <td className="px-5 py-3.5 text-[#FFB020]">شغّال فعلياً</td>
                <td className="px-5 py-3.5">تحويل الكلام باللهجة العراقية إلى نص مكتوب داخل مربع الرسالة مع إيقاف يدوي، تعديل النص، ورد مكتوب على الشاشة (ودعم Gemini STT احتياطي).</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">وضع اللعب المساعد</td>
                <td className="px-5 py-3.5 text-[#FFB020]">شغّال فعلياً</td>
                <td className="px-5 py-3.5">لعبة «جمر اللافا» مدمجة مع مرافقة Mouse Lava الحية بدون ما يغلق أو يوقف اللعبة.</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">محرك المهام وقراءة الملفات</td>
                <td className="px-5 py-3.5 text-[#FFB020]">شغّال فعلياً</td>
                <td className="px-5 py-3.5">تخطيط حقيقي، تنفيذ خطوة بخطوة مع نسبة التقدم، قراءة ملفات الكود، وتنزيل النتيجة النهائية.</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">مؤشر الماوس والأوامر خارج التطبيق</td>
                <td className="px-5 py-3.5 text-[#FFB020]">جسر Kotlin + داخل الواجهة</td>
                <td className="px-5 py-3.5">بالمتصفح يتحرك المؤشر ويضغط بموافقتك داخل الواجهة فقط. فتح YouTube/الإعدادات والرجوع والضغط فوق التطبيقات الأخرى تتنفذ فعلياً داخل مشروع Android Kotlin عبر <code dir="ltr" className="font-mono">MouseLavaAndroidBridge</code> و<code dir="ltr" className="font-mono">AccessibilityService</code>.</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-semibold text-[#F5EFEA]">التطبيق و APK</td>
                <td className="px-5 py-3.5 text-[#B8ABA0]">PWA + مشروع Kotlin ZIP</td>
                <td className="px-5 py-3.5">قابل للتثبيت كـ PWA فوراً، مع مشروع Android Studio Kotlin جاهز لبناء APK واختباره على هاتف حقيقي.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[#FFDEBE]/15 bg-[#141210] p-6">
            <h3 className="text-lg font-bold text-[#F5EFEA]">التثبيت على iPhone / iPad</h3>
            <p className="text-sm leading-7 text-[#B8ABA0]">
              1. اضغط زر <strong>المشاركة (Share)</strong> بمتصفح Safari.<br />
              2. انزل للأسفل واختار <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full rounded-xl bg-[#FF5A1F] py-2.5 text-sm font-semibold text-[#FFF8F2]"
            >
              تمام
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

# مشروع Android الحقيقي — iBock AI (Mouse Lava)

هذا المجلد (`/android`) يحتوي على مشروع Android Kotlin حقيقي ومتكامل يربط واجهة **iBock AI — Mouse Lava** بالنظام الفعلي لهاتف Android عبر:

- **`MouseLavaAccessibilityService.kt`**: يرسم مؤشر ماوس حقيقي فوق كل التطبيقات (`TYPE_ACCESSIBILITY_OVERLAY`) مرتبط بشخصية **Mouse Lava** المصغرة، ويحرّكه بسلاسة (`ValueAnimator`) وينفّذ الضغط الحقيقي (`dispatchGesture`) والتنقل (`GLOBAL_ACTION_BACK`, `GLOBAL_ACTION_HOME`, `GLOBAL_ACTION_RECENTS`).
- **`MouseLavaBridge.kt`**: الجسر الرسمي `@JavascriptInterface` الذي يُحقن في `WebView` باسم `window.MouseLavaAndroidBridge` بقائمة أوامر صارمة (`open_app`, `system_nav`, `move_cursor`, `click_cursor`, `set_cursor_visible`, `set_cursor_step`, `click_text`).
- **`AppLauncher.kt`**: يفتح التطبيقات الحقيقية المثبّتة على الهاتف مثل **YouTube** (`com.google.android.youtube`) و**Settings** و**WhatsApp** و**Instagram** و**Telegram** و**Chrome** و**Maps** و**Camera** (دون روابط ويب مزيّفة؛ إذا لم يكن التطبيق مثبّتاً يرجع `false` بوضوح).
- **`MainActivity.kt`**: يشغّل واجهة التطبيق مع شريط علوي داكن يعرض حالة خدمة إمكانية الوصول مباشرةً مع أزرار تفعيل الصلاحية وإظهار/إخفاء الماوس، ويطلب صلاحية الميكروفون `RECORD_AUDIO`.

---

## ملاحظة صادقة حول بيئة البناء

بيئة الويب السحابية هذه لا تحتوي على Android SDK أو `gradle` أو `adb` أو هاتف Android حقيقي، لذلك يجب بناء الـ APK واختباره على هاتف حقيقي باستخدام **Android Studio**.

---

## خطوات بناء APK حقيقي (طريقتان)

### الطريقة 1: عبر GitHub Actions (بدون تثبيت Android Studio)
1. ادفع هذا المشروع إلى مستودع GitHub (يتضمن ملف `.github/workflows/build-android-apk.yml`).
2. من تبويب **Actions** في GitHub، شغّل Workflow باسم **Build iBock AI Mouse Lava APK** (أو يعمل تلقائياً عند أي تعديل داخل مجلد `android/`).
3. بعد اكتمال البناء، نزّل ملف **`app-debug.apk`** من **Artifacts** وثبّته على هاتفك.

### الطريقة 2: عبر Android Studio
1. افتح مجلد `android` في **Android Studio** (إصدار Hedgehog أو أحدث مع JDK 17).
2. تأكد من رابط الخادم في ملف `gradle.properties`:
   ```properties
   ibock.serverUrl=https://your-live-ibock-url.run.app
   ```
   *(ملاحظة: عند تحميل المشروع من زر التحميل داخل التطبيق `/api/android-starter` يتم حقن الرابط الحي تلقائياً).*
3. انتظر اكتمال **Gradle Sync**.
4. وصّل هاتف Android عبر USB (مع تفعيل **USB Debugging**) أو ابنِ APK من:
   `Build → Build Bundle(s) / APK(s) → Build APK(s)`.
5. ثبّت التطبيق وافتحه، ثم:
   - امنح صلاحية **الميكروفون (Microphone)**.
   - اضغط **تفعيل الصلاحية** ← اختر **Mouse Lava — مؤشر وتحكم النظام** ← فعّله.
   - فعّل **إظهار الماوس** إن لم يظهر تلقائياً.

---

## اختبارات القبول على الهاتف الحقيقي

1. اضغط زر المايك داخل التطبيق وقل: **"تحرك يمين"** → أوقف المايك → اضغط **إرسال** → وافق على الطلب → يتحرك مؤشر **Mouse Lava** فوق الشاشة.
2. قل: **"اضغط"** → وافق على الطلب → ينفذ `dispatchGesture` نقرة حقيقية في موقع المؤشر مع حلقة توهج.
3. قل: **"افتح يوتيوب"** → وافق على الطلب → يفتح تطبيق **YouTube الحقيقي** (`com.google.android.youtube`).
4. وأنت داخل YouTube، أو بالرجوع للخدمة عبر الأوامر الصوتية، جرّب **"ارجع"** و**"افتح الإعدادات"** و**"الشاشة الرئيسية"**.
5. تأكد أن مؤشر **Mouse Lava** يبقى ظاهراً وقادراً على الحركة فوق التطبيقات الأخرى طالما خيار إظهار الماوس مفعّل.

# دليل تجهيز ونشر iBock AI — Mouse Lava على Google Play

تم تحديث المشروع ليتوافق مع متطلبات **Google Play العامة وخصوصية الأطفال (Families Policy)** لعام 2026:

## ما تم تجهيزه داخل الكود فعلياً:
- **`compileSdk = 36` و`targetSdk = 36` (Android 16)** — يطابق شرط Google Play للتطبيقات الجديدة في 2026.
- **إزالة إذن `SYSTEM_ALERT_WINDOW` غير المستخدم** — تقليل الأذونات الحساسة للحد الأدنى فقط (`INTERNET` و`RECORD_AUDIO` وخدمة `AccessibilityService` الاختيارية).
- **إصلاح `android:exported="true"` مع `BIND_ACCESSIBILITY_SERVICE`** في `AndroidManifest.xml` للتوافق التام مع Android 12–16.
- **نافذة الإفصاح الواضح (Prominent Disclosure)** داخل `MainActivity.kt` قبل فتح إعدادات إمكانية الوصول، توضح للأهل والمستخدمين باللغة العربية كيف ولماذا تعمل الخدمة وإمكانية إيقافها بأي وقت.
- **صفحة سياسة خصوصية عامة وحقيقية** متوفرة على المسار **`/privacy.html`** (بدون إعلانات، بدون تتبع، وببريد تواصل `wnwny709@gmail.com`) ومرتبطة مباشرةً بزر **«الخصوصية»** داخل التطبيق.
- **ضوابط أمان الأطفال (Child-Safe AI Guardrails)** في الخادم (`server.ts`) لمنع المحتوى المؤذي أو طلب بيانات شخصية من الأطفال، مع ردود عراقية لطيفة وآمنة ومناسبة للعائلة.
- **بناء ملفين تلقائياً في GitHub Actions:**
  1. `app-debug.apk` — للتجربة والتثبيت المباشر على هواتف Android.
  2. `app-release.aab` — حزمة Android App Bundle المطلوبة للرفع إلى Google Play Console.

---

## خطوات النشر الفعلي على Google Play Console (لا يمكن تنفيذها نيابةً عنك):

1. **إنشاء حساب Google Play Console:** (رسوم لمرة واحدة 25 دولاراً من Google + توثيق الهوية).
2. **إنشاء مفتاح التوقيع (`Upload Keystore`):** لا ترفع ملف `app-release.aab` غير موقّع؛ وقّعه باستخدام مفتاحك الخاص في Android Studio (`Build → Generate Signed Bundle / APK`) أو عبر **GitHub Actions Secrets**، وفعّل **Play App Signing**.
3. **إعداد البطاقة العامة للتطبيق:**
   - رابط سياسة الخصوصية: `https://ais-pre-dsavy7yewxapd5wg2cdcko-1040975126146.europe-west2.run.app/privacy.html`
   - أيقونة 512×512 PNG ورسوم مميزة (Feature Graphic 1024×500) ولقطات شاشة حقيقية من الهاتف.
4. **استبيان أمان البيانات (Data Safety):** وضّح أن التطبيق لا يحتوي على إعلانات، لا يبيع أو يشارك بيانات، ويستخدم الميكروفون مؤقتاً فقط عند ضغط زر المايك لتحويل الكلام إلى نص.
5. **مراجعة `AccessibilityService` (نقطة حاسمة):** Google Play ترفض تطبيقات الأطفال/العامة التي تطلب `AccessibilityService` إذا لم تُثبت أنه ميزة مساعدة أساسية مخصصة للتحكم الصوتي/إمكانية الوصول مع فيديو توضيحي ونموذج **Permission Declaration Form**. إذا كان هدفك الأساسي قبولاً سريعاً كـ **تطبيق أطفال (Designed for Families)**، فكّر بتوفير نسخة Google Play خفيفة بدون `AccessibilityService` (للدردشة والمايك والألعاب والمهام فقط)، ونسخة التحكم الكامل للمستخدمين الذين يحتاجون المؤشر المساعد.
6. **تصنيف المحتوى (IARC) والفئة العمرية (Target Audience):** أكمل الاستبيان واختر سياسة العائلات إذا كان التطبيق موجّهاً للأطفال.
7. **الاختبار المغلق (Closed Testing):** إذا كان حسابك شخصياً جديداً، تطلب Google اختبار التطبيق مع 12 مختبراً على الأقل لمدة 14 يوماً قبل الإطلاق العام.

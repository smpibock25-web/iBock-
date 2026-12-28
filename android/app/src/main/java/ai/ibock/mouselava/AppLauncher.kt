package ai.ibock.mouselava

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.MediaStore
import android.provider.Settings
import java.util.Locale

data class LaunchResult(
    val ok: Boolean,
    val message: String,
    val resolvedPackage: String? = null
)

object AppLauncher {

    private val aliasPackages: Map<String, List<String>> = mapOf(
        "youtube" to listOf("com.google.android.youtube"),
        "يوتيوب" to listOf("com.google.android.youtube"),
        "اليوتيوب" to listOf("com.google.android.youtube"),
        "whatsapp" to listOf("com.whatsapp", "com.whatsapp.w4b"),
        "واتساب" to listOf("com.whatsapp", "com.whatsapp.w4b"),
        "الواتساب" to listOf("com.whatsapp", "com.whatsapp.w4b"),
        "instagram" to listOf("com.instagram.android"),
        "انستغرام" to listOf("com.instagram.android"),
        "انستا" to listOf("com.instagram.android"),
        "telegram" to listOf("org.telegram.messenger"),
        "تيليجرام" to listOf("org.telegram.messenger"),
        "تليغرام" to listOf("org.telegram.messenger"),
        "تليكرام" to listOf("org.telegram.messenger"),
        "تلي" to listOf("org.telegram.messenger"),
        "chrome" to listOf("com.android.chrome"),
        "كروم" to listOf("com.android.chrome"),
        "المتصفح" to listOf("com.android.chrome"),
        "maps" to listOf("com.google.android.apps.maps"),
        "خرائط" to listOf("com.google.android.apps.maps"),
        "الخرائط" to listOf("com.google.android.apps.maps"),
        "pubg" to listOf("com.tencent.ig", "com.pubg.imobile"),
        "ببجي" to listOf("com.tencent.ig", "com.pubg.imobile"),
        "cod" to listOf("com.activision.callofduty.shooter"),
        "كول اوف ديوتي" to listOf("com.activision.callofduty.shooter")
    )

    private val settingsAliases = setOf("settings", "اعدادات", "إعدادات", "الاعدادات", "الإعدادات", "ضبط", "الضبط")
    private val cameraAliases = setOf("camera", "كاميرا", "الكاميرا")

    fun launch(context: Context, requestedName: String?, explicitPackage: String? = null): LaunchResult {
        val rawName = requestedName?.trim().orEmpty()
        val normalized = normalizeArabic(rawName)
        val pm = context.packageManager

        if (normalized in settingsAliases || explicitPackage == "android.settings.SETTINGS") {
            return startSafe(
                context,
                Intent(Settings.ACTION_SETTINGS),
                "تم فتح إعدادات الهاتف.",
                "com.android.settings"
            )
        }

        if (normalized in cameraAliases) {
            return startSafe(
                context,
                Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA),
                "تم فتح تطبيق الكاميرا.",
                null
            )
        }

        // 1) Explicit package name if provided and installed
        if (!explicitPackage.isNullOrBlank() && explicitPackage.contains('.')) {
            val launchIntent = pm.getLaunchIntentForPackage(explicitPackage.trim())
            if (launchIntent != null) {
                return startSafe(
                    context,
                    launchIntent,
                    "تم فتح التطبيق بنجاح.",
                    explicitPackage.trim()
                )
            }
        }

        // 2) Known alias mapping (strictly real installed apps — never fake browser links)
        val candidates = mutableListOf<String>()
        aliasPackages[normalized]?.let { candidates.addAll(it) }
        if (candidates.isEmpty() && normalized.length >= 2) {
            for ((key, pkgs) in aliasPackages) {
                if (normalized.contains(key) || key.contains(normalized)) {
                    candidates.addAll(pkgs)
                }
            }
        }
        for (pkg in candidates.distinct()) {
            val launchIntent = pm.getLaunchIntentForPackage(pkg)
            if (launchIntent != null) {
                return startSafe(
                    context,
                    launchIntent,
                    "تم فتح التطبيق المثبّت: ${rawName.ifEmpty { pkg }}.",
                    pkg
                )
            }
        }

        // 3) Fallback: search installed launcher app display labels
        if (normalized.length >= 2) {
            val mainIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            @Suppress("DEPRECATION")
            val apps = pm.queryIntentActivities(mainIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val match = apps.firstOrNull { info ->
                val label = normalizeArabic(info.loadLabel(pm).toString())
                label == normalized || label.contains(normalized)
            }
            if (match != null) {
                val pkg = match.activityInfo.packageName
                val launchIntent = pm.getLaunchIntentForPackage(pkg)
                if (launchIntent != null) {
                    val label = match.loadLabel(pm).toString()
                    return startSafe(context, launchIntent, "تم فتح $label.", pkg)
                }
            }
        }

        return LaunchResult(
            ok = false,
            message = "لم أتمكن من العثور على التطبيق \"${rawName.ifEmpty { explicitPackage.orEmpty() }}\" مثبّتاً على الهاتف."
        )
    }

    private fun startSafe(
        context: Context,
        intent: Intent,
        successMessage: String,
        pkg: String?
    ): LaunchResult {
        return try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
            context.startActivity(intent)
            LaunchResult(ok = true, message = successMessage, resolvedPackage = pkg)
        } catch (e: Exception) {
            LaunchResult(
                ok = false,
                message = "تعذّر فتح التطبيق: ${e.localizedMessage ?: "خطأ غير معروف"}"
            )
        }
    }

    private fun normalizeArabic(input: String): String {
        return input
            .lowercase(Locale.ROOT)
            .replace("أ", "ا")
            .replace("إ", "ا")
            .replace("آ", "ا")
            .replace("ة", "ه")
            .replace("ى", "ي")
            .replace(Regex("[\\u064B-\\u0652\\u0640]"), "")
            .trim()
    }
}

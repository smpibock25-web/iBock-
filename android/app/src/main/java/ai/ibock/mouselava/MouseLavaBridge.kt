package ai.ibock.mouselava

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONObject

class MouseLavaBridge(private val context: Context) {

    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun isAvailable(): Boolean = true

    @JavascriptInterface
    fun getStatusJson(): String {
        val service = MouseLavaAccessibilityService.instance
        return JSONObject()
            .put("isNativeAndroid", true)
            .put("accessibilityEnabled", service != null)
            .put("overlayEnabled", Settings.canDrawOverlays(context))
            .put("cursorEnabled", MouseLavaAccessibilityService.isCursorEnabled(context))
            .put("cursorVisible", service?.isOverlayVisible ?: false)
            .put("cursorX", (service?.cursorX ?: 0f).toInt())
            .put("cursorY", (service?.cursorY ?: 0f).toInt())
            .put("cursorStepPx", MouseLavaAccessibilityService.getCursorStepPx(context))
            .toString()
    }

    @JavascriptInterface
    fun openAccessibilitySettings() {
        mainHandler.post {
            try {
                val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            } catch (_: Exception) {
            }
        }
    }

    @JavascriptInterface
    fun openOverlaySettings() {
        mainHandler.post {
            try {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${context.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            } catch (_: Exception) {
            }
        }
    }

    @JavascriptInterface
    fun executeAction(actionJson: String): String {
        return try {
            val json = JSONObject(actionJson)
            val type = json.optString("type").trim()
            val target = json.optString("target").trim()
            val payloadStr = json.optString("payload").trim()
            val payloadObj = json.optJSONObject("payload") ?: run {
                if (payloadStr.startsWith("{")) {
                    try {
                        JSONObject(payloadStr)
                    } catch (_: Exception) {
                        JSONObject()
                    }
                } else {
                    JSONObject()
                }
            }

            when (type) {
                "open_app" -> {
                    val appName = payloadObj.optString("appName")
                        .ifBlank { target }
                        .ifBlank { json.optString("label") }
                    val pkg = payloadObj.optString("packageName").takeIf { it.isNotBlank() }
                    val result = AppLauncher.launch(context, appName, pkg)
                    jsonResult(result.ok, result.message)
                }

                "system_nav" -> {
                    val service = MouseLavaAccessibilityService.instance
                        ?: return jsonResult(false, "خدمة إمكانية الوصول غير مفعّلة. فعّلها من إعدادات الهاتف أولاً.")
                    val nav = payloadObj.optString("nav").ifBlank { target }.ifBlank { "back" }
                    val ok = service.performSystemNav(nav)
                    val msg = if (ok) "تم تنفيذ أمر التنقل: $nav." else "تعذّر تنفيذ أمر التنقل المطلوب."
                    jsonResult(ok, msg)
                }

                "move_cursor" -> {
                    val service = MouseLavaAccessibilityService.instance
                        ?: return jsonResult(false, "خدمة إمكانية الوصول غير مفعّلة، لذلك لا يمكن تحريك المؤشر فوق النظام.")
                    val step = MouseLavaAccessibilityService.getCursorStepPx(context).toFloat()
                    val dest: Pair<Int, Int> = if (payloadObj.has("x") && payloadObj.has("y")) {
                        val tx = payloadObj.optDouble("x", service.cursorX.toDouble()).toFloat().coerceIn(0f, 4000f)
                        val ty = payloadObj.optDouble("y", service.cursorY.toDouble()).toFloat().coerceIn(0f, 6000f)
                        service.moveCursorTo(tx, ty)
                    } else {
                        var dx = payloadObj.optDouble("dx", 0.0).toFloat().coerceIn(-2000f, 2000f)
                        var dy = payloadObj.optDouble("dy", 0.0).toFloat().coerceIn(-2000f, 2000f)
                        if (dx == 0f && dy == 0f) {
                            when (target.lowercase()) {
                                "right" -> {
                                    dx = step
                                    service.moveCursorBy(dx, dy)
                                }
                                "left" -> {
                                    dx = -step
                                    service.moveCursorBy(dx, dy)
                                }
                                "up" -> {
                                    dy = -step
                                    service.moveCursorBy(dx, dy)
                                }
                                "down" -> {
                                    dy = step
                                    service.moveCursorBy(dx, dy)
                                }
                                "center" -> {
                                    val dm = context.resources.displayMetrics
                                    service.moveCursorTo(dm.widthPixels * 0.5f, dm.heightPixels * 0.5f)
                                }
                                else -> service.moveCursorBy(step, 0f)
                            }
                        } else {
                            service.moveCursorBy(dx, dy)
                        }
                    }
                    JSONObject()
                        .put("ok", true)
                        .put("cursorX", dest.first)
                        .put("cursorY", dest.second)
                        .put("message", "تم تحريك مؤشر Mouse Lava إلى (${dest.first}, ${dest.second}) على شاشة الهاتف.")
                        .toString()
                }

                "click_cursor" -> {
                    val service = MouseLavaAccessibilityService.instance
                        ?: return jsonResult(false, "خدمة إمكانية الوصول غير مفعّلة، لذلك لا يمكن تنفيذ الضغط الحقيقي.")
                    service.clickAtCursor()
                    JSONObject()
                        .put("ok", true)
                        .put("cursorX", service.cursorX.toInt())
                        .put("cursorY", service.cursorY.toInt())
                        .put("message", "تم تنفيذ نقرة حقيقية في موقع مؤشر Mouse Lava.")
                        .toString()
                }

                "set_cursor_visible" -> {
                    val visible = when {
                        payloadObj.has("visible") -> payloadObj.optBoolean("visible", true)
                        payloadStr.equals("off", ignoreCase = true) || payloadStr.equals("false", ignoreCase = true) -> false
                        target.equals("off", ignoreCase = true) || target.equals("false", ignoreCase = true) -> false
                        else -> true
                    }
                    MouseLavaAccessibilityService.setCursorEnabledPref(context, visible)
                    val service = MouseLavaAccessibilityService.instance
                    if (service != null) {
                        if (visible) service.showCursor() else service.hideCursor()
                        jsonResult(true, if (visible) "تم تشغيل مؤشر Mouse Lava." else "تم إيقاف مؤشر Mouse Lava.")
                    } else {
                        jsonResult(
                            true,
                            "تم حفظ حالة المؤشر (${if (visible) "مفعّل" else "موقوف"}). فعّل خدمة إمكانية الوصول ليظهر فوق كل التطبيقات."
                        )
                    }
                }

                "set_cursor_step" -> {
                    val stepPx = (
                        if (payloadObj.has("stepPx")) payloadObj.optInt("stepPx", MouseLavaAccessibilityService.DEFAULT_STEP_PX)
                        else payloadStr.toIntOrNull() ?: target.toIntOrNull() ?: MouseLavaAccessibilityService.DEFAULT_STEP_PX
                        ).coerceIn(20, 600)
                    MouseLavaAccessibilityService.setCursorStepPref(context, stepPx)
                    JSONObject()
                        .put("ok", true)
                        .put("cursorStepPx", stepPx)
                        .put("message", "تم تحديث خطوة حركة الماوس إلى ${stepPx}px.")
                        .toString()
                }

                "click_text" -> {
                    val service = MouseLavaAccessibilityService.instance
                        ?: return jsonResult(false, "خدمة إمكانية الوصول غير مفعّلة.")
                    val text = payloadObj.optString("text").ifBlank { target }
                    val ok = service.clickNodeByText(text)
                    val msg = if (ok) "تم الضغط على العنصر: $text." else "لم يتم العثور على عنصر قابل للضغط باسم: $text."
                    jsonResult(ok, msg)
                }

                else -> jsonResult(false, "نوع الأمر غير مدعوم في جسر Android: $type")
            }
        } catch (e: Exception) {
            jsonResult(false, "خطأ في تنفيذ أمر Android: ${e.localizedMessage ?: "غير معروف"}")
        }
    }

    private fun jsonResult(ok: Boolean, message: String): String {
        return JSONObject()
            .put("ok", ok)
            .put("message", message)
            .toString()
    }
}

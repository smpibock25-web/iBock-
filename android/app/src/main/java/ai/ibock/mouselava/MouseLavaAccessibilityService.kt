package ai.ibock.mouselava

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Point
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.animation.DecelerateInterpolator
import kotlin.math.max
import kotlin.math.min

class MouseLavaAccessibilityService : AccessibilityService() {

    companion object {
        const val PREFS_NAME = "mouse_lava_prefs"
        const val KEY_CURSOR_ENABLED = "cursor_enabled"
        const val KEY_CURSOR_STEP = "cursor_step_px"
        const val DEFAULT_STEP_PX = 140

        @Volatile
        var instance: MouseLavaAccessibilityService? = null
            private set

        fun isServiceConnected(): Boolean = instance != null

        fun isCursorEnabled(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_CURSOR_ENABLED, true)
        }

        fun getCursorStepPx(context: Context): Int {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getInt(KEY_CURSOR_STEP, DEFAULT_STEP_PX)
                .coerceIn(20, 600)
        }

        fun setCursorEnabledPref(context: Context, enabled: Boolean) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_CURSOR_ENABLED, enabled)
                .apply()
        }

        fun setCursorStepPref(context: Context, stepPx: Int) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putInt(KEY_CURSOR_STEP, stepPx.coerceIn(20, 600))
                .apply()
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var windowManager: WindowManager? = null
    private var cursorView: MouseLavaCursorView? = null
    private var layoutParams: WindowManager.LayoutParams? = null
    private var moveAnimator: ValueAnimator? = null

    @Volatile
    private var screenWidth = 1080

    @Volatile
    private var screenHeight = 2400

    @Volatile
    var cursorX: Float = 540f
        private set

    @Volatile
    var cursorY: Float = 1200f
        private set

    @Volatile
    private var targetCursorX: Float = 540f

    @Volatile
    private var targetCursorY: Float = 1200f

    @Volatile
    var isOverlayVisible: Boolean = false
        private set

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        updateScreenBounds()
        cursorX = screenWidth * 0.5f
        cursorY = screenHeight * 0.5f
        targetCursorX = cursorX
        targetCursorY = cursorY

        if (isCursorEnabled(this)) {
            showCursor()
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Active inspection occurs only when the user approves a command.
    }

    override fun onInterrupt() {
        // Nothing continuous to tear down.
    }

    override fun onDestroy() {
        removeCursorView()
        instance = null
        super.onDestroy()
    }

    private fun updateScreenBounds() {
        val wm = windowManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = wm.currentWindowMetrics.bounds
            screenWidth = max(320, bounds.width())
            screenHeight = max(480, bounds.height())
        } else {
            val point = Point()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealSize(point)
            screenWidth = max(320, point.x)
            screenHeight = max(480, point.y)
        }
    }

    private fun dp(value: Float): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    fun showCursor() {
        mainHandler.post {
            setCursorEnabledPref(this, true)
            updateScreenBounds()
            if (cursorView != null) {
                cursorView?.visibility = View.VISIBLE
                isOverlayVisible = true
                return@post
            }

            val sizePx = dp(92f)
            val view = MouseLavaCursorView(this)
            val params = WindowManager.LayoutParams(
                sizePx,
                sizePx,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                x = (cursorX - view.tipOffsetX).toInt()
                y = (cursorY - view.tipOffsetY).toInt()
            }

            try {
                windowManager?.addView(view, params)
                cursorView = view
                layoutParams = params
                isOverlayVisible = true
            } catch (_: Exception) {
                isOverlayVisible = false
            }
        }
    }

    fun hideCursor() {
        mainHandler.post {
            setCursorEnabledPref(this, false)
            removeCursorView()
        }
    }

    private fun removeCursorView() {
        moveAnimator?.cancel()
        moveAnimator = null
        val view = cursorView
        if (view != null) {
            try {
                windowManager?.removeView(view)
            } catch (_: Exception) {
            }
        }
        cursorView = null
        layoutParams = null
        isOverlayVisible = false
    }

    fun moveCursorBy(dx: Float, dy: Float): Pair<Int, Int> {
        updateScreenBounds()
        val destX = clamp(targetCursorX + dx, 12f, (screenWidth - 12).toFloat())
        val destY = clamp(targetCursorY + dy, 24f, (screenHeight - 24).toFloat())
        targetCursorX = destX
        targetCursorY = destY
        mainHandler.post {
            animateCursorTo(destX, destY)
        }
        return destX.toInt() to destY.toInt()
    }

    fun moveCursorTo(x: Float, y: Float): Pair<Int, Int> {
        updateScreenBounds()
        val destX = clamp(x, 12f, (screenWidth - 12).toFloat())
        val destY = clamp(y, 24f, (screenHeight - 24).toFloat())
        targetCursorX = destX
        targetCursorY = destY
        mainHandler.post {
            animateCursorTo(destX, destY)
        }
        return destX.toInt() to destY.toInt()
    }

    private fun animateCursorTo(targetX: Float, targetY: Float) {
        if (!isOverlayVisible) {
            showCursor()
        }
        moveAnimator?.cancel()
        val startX = cursorX
        val startY = cursorY

        moveAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 240L
            interpolator = DecelerateInterpolator()
            addUpdateListener { anim ->
                val t = anim.animatedValue as Float
                cursorX = startX + (targetX - startX) * t
                cursorY = startY + (targetY - startY) * t
                applyOverlayPosition()
            }
            start()
        }
    }

    private fun applyOverlayPosition() {
        val view = cursorView ?: return
        val params = layoutParams ?: return
        params.x = (cursorX - view.tipOffsetX).toInt()
        params.y = (cursorY - view.tipOffsetY).toInt()
        try {
            windowManager?.updateViewLayout(view, params)
        } catch (_: Exception) {
        }
    }

    fun clickAtCursor(onDone: ((Boolean) -> Unit)? = null) {
        mainHandler.post {
            if (!isOverlayVisible) {
                showCursor()
            }
            cursorView?.triggerRipple()

            val tapX = clamp(targetCursorX, 4f, (screenWidth - 4).toFloat())
            val tapY = clamp(targetCursorY, 4f, (screenHeight - 4).toFloat())
            val path = Path().apply { moveTo(tapX, tapY) }
            val stroke = GestureDescription.StrokeDescription(path, 0L, 65L)
            val gesture = GestureDescription.Builder().addStroke(stroke).build()

            val dispatched = dispatchGesture(
                gesture,
                object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        onDone?.invoke(true)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        onDone?.invoke(false)
                    }
                },
                mainHandler
            )
            if (!dispatched) {
                onDone?.invoke(false)
            }
        }
    }

    fun performSystemNav(nav: String): Boolean {
        val action = when (nav.lowercase()) {
            "back" -> GLOBAL_ACTION_BACK
            "home" -> GLOBAL_ACTION_HOME
            "recents" -> GLOBAL_ACTION_RECENTS
            "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
            else -> return false
        }
        return performGlobalAction(action)
    }

    fun clickNodeByText(query: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val needle = query.trim()
        if (needle.isEmpty()) return false
        val found = findNodeMatching(root, needle) ?: return false
        var current: AccessibilityNodeInfo? = found
        while (current != null) {
            if (current.isClickable) {
                return current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            current = current.parent
        }
        return false
    }

    private fun findNodeMatching(node: AccessibilityNodeInfo?, needle: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val text = node.text?.toString().orEmpty()
        val desc = node.contentDescription?.toString().orEmpty()
        if (text.contains(needle, ignoreCase = true) || desc.contains(needle, ignoreCase = true)) {
            return node
        }
        for (i in 0 until node.childCount) {
            val childMatch = findNodeMatching(node.getChild(i), needle)
            if (childMatch != null) return childMatch
        }
        return null
    }

    private fun clamp(value: Float, low: Float, high: Float): Float {
        return max(low, min(high, value))
    }

    /**
     * Custom volcanic cursor view: glowing magma arrow physically tethered
     * to a miniature Mouse Lava volcanic mouse head emblem with animated ripple.
     */
    private inner class MouseLavaCursorView(context: Context) : View(context) {
        private val density = context.resources.displayMetrics.density
        val tipOffsetX = 12f * density
        val tipOffsetY = 10f * density

        private var rippleProgress = 1f
        private var rippleAnimator: ValueAnimator? = null

        private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(120, 255, 90, 31)
            style = Paint.Style.FILL
        }
        private val ripplePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFB020")
            style = Paint.Style.STROKE
            strokeWidth = 2.6f * density
        }
        private val arrowFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FF5A1F")
            style = Paint.Style.FILL
        }
        private val arrowStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFF2DE")
            style = Paint.Style.STROKE
            strokeWidth = 1.8f * density
            strokeJoin = Paint.Join.ROUND
        }
        private val tetherPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFB020")
            style = Paint.Style.STROKE
            strokeWidth = 2.2f * density
            strokeCap = Paint.Cap.ROUND
        }
        private val obsidianPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#181311")
            style = Paint.Style.FILL
        }
        private val earRimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FF5A1F")
            style = Paint.Style.STROKE
            strokeWidth = 1.6f * density
        }
        private val eyeAmberPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFB020")
            style = Paint.Style.FILL
        }
        private val eyeSparkPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#FFF8E7")
            style = Paint.Style.FILL
        }

        private val pointerPath = Path().apply {
            val d = density
            moveTo(tipOffsetX, tipOffsetY)
            lineTo(tipOffsetX + 20f * d, tipOffsetY + 12f * d)
            lineTo(tipOffsetX + 11f * d, tipOffsetY + 14.5f * d)
            lineTo(tipOffsetX + 15.5f * d, tipOffsetY + 23.5f * d)
            lineTo(tipOffsetX + 11.2f * d, tipOffsetY + 25.5f * d)
            lineTo(tipOffsetX + 6.8f * d, tipOffsetY + 16.5f * d)
            lineTo(tipOffsetX + 1f * d, tipOffsetY + 22.5f * d)
            close()
        }

        private val tetherPath = Path().apply {
            val d = density
            moveTo(tipOffsetX + 14f * d, tipOffsetY + 24f * d)
            quadTo(tipOffsetX + 22f * d, tipOffsetY + 34f * d, tipOffsetX + 34f * d, tipOffsetY + 34f * d)
        }

        fun triggerRipple() {
            rippleAnimator?.cancel()
            rippleAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 420L
                interpolator = DecelerateInterpolator()
                addUpdateListener {
                    rippleProgress = it.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val d = density

            // Expanding tap ripple at exact arrow tip
            if (rippleProgress < 1f) {
                val radius = (6f + rippleProgress * 26f) * d
                ripplePaint.alpha = ((1f - rippleProgress) * 235f).toInt()
                canvas.drawCircle(tipOffsetX, tipOffsetY, radius, ripplePaint)
            }

            // Ambient magma halo behind pointer tip
            canvas.drawCircle(tipOffsetX + 8f * d, tipOffsetY + 11f * d, 14f * d, glowPaint)

            // Glowing tether conduit linking pointer to miniature Mouse Lava head
            canvas.drawPath(tetherPath, tetherPaint)

            // Volcanic pointer arrow
            canvas.drawPath(pointerPath, arrowFillPaint)
            canvas.drawPath(pointerPath, arrowStrokePaint)

            // Miniature linked Mouse Lava volcanic head emblem
            val headCx = tipOffsetX + 43f * d
            val headCy = tipOffsetY + 38f * d
            // Ears
            canvas.drawCircle(headCx - 10f * d, headCy - 11f * d, 6.2f * d, obsidianPaint)
            canvas.drawCircle(headCx - 10f * d, headCy - 11f * d, 6.2f * d, earRimPaint)
            canvas.drawCircle(headCx + 10f * d, headCy - 11f * d, 6.2f * d, obsidianPaint)
            canvas.drawCircle(headCx + 10f * d, headCy - 11f * d, 6.2f * d, earRimPaint)
            // Head shell
            canvas.drawCircle(headCx, headCy, 13.5f * d, obsidianPaint)
            canvas.drawCircle(headCx, headCy, 13.5f * d, earRimPaint)
            // Luminous amber-gold eyes
            canvas.drawCircle(headCx - 4.8f * d, headCy - 1.5f * d, 3.0f * d, eyeAmberPaint)
            canvas.drawCircle(headCx + 4.8f * d, headCy - 1.5f * d, 3.0f * d, eyeAmberPaint)
            canvas.drawCircle(headCx - 4.0f * d, headCy - 2.3f * d, 1.1f * d, eyeSparkPaint)
            canvas.drawCircle(headCx + 5.6f * d, headCy - 2.3f * d, 1.1f * d, eyeSparkPaint)
            // Glowing magma nose speck
            canvas.drawCircle(headCx, headCy + 4.4f * d, 1.7f * d, arrowFillPaint)
        }
    }
}

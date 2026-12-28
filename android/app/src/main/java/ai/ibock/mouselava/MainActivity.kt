package ai.ibock.mouselava

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var statusLabel: TextView
    private lateinit var accessibilityBtn: Button
    private lateinit var cursorToggleBtn: Button

    private var pendingMicRequest: PermissionRequest? = null
    private val serverUrl: String by lazy { BuildConfig.IBOCK_SERVER_URL }
    private val allowedHost: String? by lazy { Uri.parse(serverUrl).host }

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingMicRequest
        pendingMicRequest = null
        if (req != null) {
            if (granted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B0A09"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        root.addView(buildStatusBar())

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            setBackgroundColor(Color.parseColor("#0B0A09"))
        }
        configureWebView(webView)
        root.addView(webView)

        setContentView(root)
        ensureAudioPermission()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        webView.loadUrl(serverUrl)
    }

    override fun onResume() {
        super.onResume()
        refreshNativeStatus()
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface("MouseLavaAndroidBridge")
        webView.destroy()
        super.onDestroy()
    }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    private fun buildStatusBar(): LinearLayout {
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#141210"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        statusLabel = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#F7F2ED"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        accessibilityBtn = makeBarButton(getString(R.string.btn_enable_accessibility), "#FF5A1F").apply {
            setOnClickListener {
                showAccessibilityDisclosureDialog()
            }
        }

        cursorToggleBtn = makeBarButton(getString(R.string.btn_toggle_cursor_off), "#2A2421").apply {
            setOnClickListener {
                val next = !MouseLavaAccessibilityService.isCursorEnabled(this@MainActivity)
                MouseLavaAccessibilityService.setCursorEnabledPref(this@MainActivity, next)
                val svc = MouseLavaAccessibilityService.instance
                if (svc != null) {
                    if (next) svc.showCursor() else svc.hideCursor()
                }
                refreshNativeStatus()
            }
        }

        val privacyBtn = makeBarButton(getString(R.string.btn_privacy), "#231E1B").apply {
            setOnClickListener {
                webView.loadUrl("${serverUrl.trimEnd('/')}/privacy.html")
            }
        }

        bar.addView(statusLabel)
        bar.addView(accessibilityBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(34)
        ).apply { marginStart = dp(6) })
        bar.addView(cursorToggleBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(34)
        ).apply { marginStart = dp(6) })
        bar.addView(privacyBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(34)
        ).apply { marginStart = dp(6) })

        refreshNativeStatus()
        return bar
    }

    private fun showAccessibilityDisclosureDialog() {
        AlertDialog.Builder(this)
            .setTitle(getString(R.string.disclosure_title))
            .setMessage(getString(R.string.disclosure_message))
            .setPositiveButton(getString(R.string.disclosure_agree)) { _, _ ->
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
            .setNegativeButton(getString(R.string.disclosure_cancel), null)
            .show()
    }

    private fun makeBarButton(label: String, bgHex: String): Button {
        return Button(this).apply {
            text = label
            textSize = 11f
            isAllCaps = false
            setTextColor(Color.parseColor("#FFF8F2"))
            setPadding(dp(10), 0, dp(10), 0)
            background = GradientDrawable().apply {
                setColor(Color.parseColor(bgHex))
                cornerRadius = dp(8).toFloat()
            }
        }
    }

    private fun refreshNativeStatus() {
        val active = MouseLavaAccessibilityService.isServiceConnected()
        statusLabel.text = getString(if (active) R.string.status_active else R.string.status_inactive)
        statusLabel.setTextColor(Color.parseColor(if (active) "#4ADE80" else "#FFB020"))
        val enabled = MouseLavaAccessibilityService.isCursorEnabled(this)
        cursorToggleBtn.text = getString(
            if (enabled) R.string.btn_toggle_cursor_off else R.string.btn_toggle_cursor_on
        )
    }

    private fun ensureAudioPermission() {
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
        }

        view.addJavascriptInterface(MouseLavaBridge(this), "MouseLavaAndroidBridge")

        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return true
                val host = uri.host
                return if (allowedHost != null && host.equals(allowedHost, ignoreCase = true)) {
                    false
                } else {
                    true
                }
            }
        }

        view.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val originHost = request.origin?.host
                    if (allowedHost != null && !originHost.equals(allowedHost, ignoreCase = true)) {
                        request.deny()
                        return@runOnUiThread
                    }
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (!wantsAudio) {
                        request.deny()
                        return@runOnUiThread
                    }
                    val granted = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (granted) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        pendingMicRequest = request
                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }
        }
    }
}

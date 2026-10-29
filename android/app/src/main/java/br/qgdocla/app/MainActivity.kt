package br.qgdocla.app

import android.annotation.SuppressLint
import android.Manifest
import android.content.ActivityNotFoundException
import android.content.pm.PackageManager
import android.os.Build
import android.webkit.JavascriptInterface
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import org.json.JSONObject
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.ProgressBar
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout

/**
 * QG do Clã — o app abre o site do clã numa tela própria.
 * Tudo o que muda no site aparece no app na hora, sem precisar instalar versão nova.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var progress: ProgressBar
    private lateinit var offline: View
    private val site: Uri = Uri.parse(BuildConfig.SITE_URL)
    private var carregou = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        splash.setKeepOnScreenCondition { !carregou }
        setContentView(R.layout.activity_main)

        web = findViewById(R.id.web)
        swipe = findViewById(R.id.swipe)
        progress = findViewById(R.id.progress)
        offline = findViewById(R.id.offline)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true            // mantém o login salvo
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
            userAgentString = "$userAgentString QGdoClaApp/${BuildConfig.VERSION_NAME}"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Ponte(), "QGNative")

        // Avisos do clã: confere em segundo plano e notifica
        AvisosWorker.criarCanal(this)
        AvisosWorker.agendar(this)
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            pedirNotificacao.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                // Páginas do próprio site e do login do Supabase ficam dentro do app
                if (url.host == site.host || url.host?.endsWith(".supabase.co") == true) return false
                abrirFora(url)   // demais links (Clash of Stats etc.) abrem no navegador
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                offline.visibility = View.GONE
            }

            override fun onPageFinished(view: WebView, url: String?) {
                entregarSessaoRenovada()
                carregou = true
                swipe.isRefreshing = false
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) {
                    carregou = true
                    swipe.isRefreshing = false
                    offline.visibility = View.VISIBLE
                }
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
            }
        }

        // Puxar para baixo atualiza (só quando a página está no topo)
        swipe.setColorSchemeResources(R.color.acento)
        swipe.setOnChildScrollUpCallback { _, _ -> web.scrollY > 0 }
        swipe.setOnRefreshListener { web.reload() }

        findViewById<Button>(R.id.retry).setOnClickListener {
            offline.visibility = View.GONE
            if (web.url.isNullOrEmpty()) web.loadUrl(BuildConfig.SITE_URL) else web.reload()
        }

        // Botão voltar do Android navega dentro do app
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(urlInicial(intent))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.let { web.loadUrl(urlInicial(intent)) }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    private val pedirNotificacao = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized && carregou) entregarSessaoRenovada()
    }

    /** Se o app renovou o acesso em segundo plano, o site recebe a sessão nova (a antiga deixa de valer). */
    private fun entregarSessaoRenovada() {
        val s = Sessao.pendenteParaSite(applicationContext) ?: return
        val sw = JSONObject()
        for (k in listOf("access_token", "refresh_token", "expires_at", "email")) sw.put(k, s.opt(k))
        web.evaluateJavascript("try{localStorage.setItem('qg.session', ${JSONObject.quote(sw.toString())});location.reload()}catch(e){}", null)
    }

    /** Funções que o site chama (window.QGNative). */
    inner class Ponte {
        @JavascriptInterface
        fun setSession(json: String?) = Sessao.salvarDoSite(applicationContext, json)

        /** Sessão que o app guardou (pode ter sido renovada em segundo plano) */
        @JavascriptInterface
        fun getSession(): String = Sessao.ler(applicationContext)?.toString() ?: ""

        /** true quando a economia de bateria pode atrasar as notificações */
        @JavascriptInterface
        fun precisaLiberarBateria(): Boolean {
            val pm = getSystemService(android.os.PowerManager::class.java) ?: return false
            return !pm.isIgnoringBatteryOptimizations(packageName)
        }

        @JavascriptInterface
        fun liberarBateria() {
            runOnUiThread {
                try {
                    startActivity(Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
                } catch (_: Exception) {
                    try { startActivity(Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (_: Exception) { }
                }
            }
        }
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    private fun urlInicial(intent: Intent?): String {
        val data = intent?.data
        return if (data != null && data.host == site.host) data.toString() else BuildConfig.SITE_URL
    }

    private fun abrirFora(url: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) { }
    }
}

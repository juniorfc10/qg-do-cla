package br.qgdocla.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONArray
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/**
 * Confere a cada ~15 min se os admins publicaram avisos novos e mostra uma notificação.
 * Não precisa de Firebase: usa a sessão que o site entregou ao app.
 */
class AvisosWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val ctx = applicationContext
        val prefs = ctx.getSharedPreferences("qg", Context.MODE_PRIVATE)
        val desde = prefs.getString(KEY_DESDE, null) ?: run {
            // primeira vez: começa de agora (não notifica avisos antigos)
            prefs.edit().putString(KEY_DESDE, agoraUtc()).apply()
            runCatching { GuerraAlarmes.atualizar(ctx) }
            return Result.success()
        }
        return try {
            val (s, token) = Sessao.token(ctx)
            val email = s.optString("email")
            val q = "avisos?select=id,titulo,descricao,tipo,created_at,created_by_email" +
                "&created_at=gt.${URLEncoder.encode(desde, "UTF-8")}&order=created_at.asc&limit=10"
            val (code, body) = Sessao.http("${s.getString("url")}/rest/v1/$q", s.getString("anon"), token, null)
            if (code !in 200..299) return if (code == 401) Result.success() else Result.retry()
            val arr = JSONArray(body)
            var ultimo = desde
            for (i in 0 until arr.length()) {
                val a = arr.getJSONObject(i)
                ultimo = a.optString("created_at", ultimo)
                if (a.optString("created_by_email").equals(email, ignoreCase = true)) continue // o próprio aviso
                notificar(ctx, a.optString("id").hashCode(), a.optString("titulo"), a.optString("descricao"), a.optString("tipo"))
            }
            prefs.edit().putString(KEY_DESDE, ultimo).apply()
            runCatching { GuerraAlarmes.atualizar(ctx) }   // lembretes de guerra
            Result.success()
        } catch (e: Sessao.Erro) {
            Result.success() // sem login: nada a fazer
        } catch (e: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val KEY_DESDE = "avisos_desde"
        private const val TRABALHO = "qg-avisos"

        private fun agoraUtc(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())

        fun agendar(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<AvisosWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            val wm = WorkManager.getInstance(ctx)
            wm.enqueueUniquePeriodicWork(TRABALHO, ExistingPeriodicWorkPolicy.KEEP, req)
            // ao abrir o app, confere na hora (agenda os lembretes de guerra já)
            wm.enqueueUniqueWork("$TRABALHO-agora", androidx.work.ExistingWorkPolicy.REPLACE,
                androidx.work.OneTimeWorkRequestBuilder<AvisosWorker>()
                    .setInitialDelay(2, TimeUnit.MINUTES)   // deixa o site abrir e renovar a sessão primeiro
                    .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build())
        }

        fun criarCanal(ctx: Context) = Notificacoes.criarCanais(ctx)

        private fun notificar(ctx: Context, id: Int, titulo: String, texto: String, tipo: String) {
            val rotulo = when (tipo) { "loja" -> "🛒 Loja"; "gratis" -> "🎁 Grátis"; "evento" -> "📅 Evento"; else -> "📢 Aviso" }
            Notificacoes.mostrar(ctx, id, Notificacoes.CANAL_AVISOS, "$rotulo: $titulo",
                texto.ifBlank { "Toque para ver no QG 👀" }, "#/eventos", "QG do Clã · Avisos")
        }
    }
}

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
            Result.success()
        } catch (e: Sessao.Erro) {
            Result.success() // sem login: nada a fazer
        } catch (e: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val KEY_DESDE = "avisos_desde"
        private const val CANAL = "avisos"
        private const val TRABALHO = "qg-avisos"

        private fun agoraUtc(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())

        fun agendar(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<AvisosWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(TRABALHO, ExistingPeriodicWorkPolicy.KEEP, req)
        }

        fun criarCanal(ctx: Context) {
            if (Build.VERSION.SDK_INT >= 26) {
                val ch = NotificationChannel(CANAL, "Avisos do clã", NotificationManager.IMPORTANCE_DEFAULT)
                ch.description = "Avisos e eventos publicados pelos admins do QG"
                ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
            }
        }

        private fun notificar(ctx: Context, id: Int, titulo: String, texto: String, tipo: String) {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
            criarCanal(ctx)
            val abrir = Intent(ctx, MainActivity::class.java)
                .setData(Uri.parse(BuildConfig.SITE_URL + "#/eventos"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            val pi = PendingIntent.getActivity(ctx, id, abrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val rotulo = when (tipo) { "loja" -> "Loja"; "gratis" -> "Grátis"; "evento" -> "Evento"; else -> "Aviso" }
            val n = NotificationCompat.Builder(ctx, CANAL)
                .setSmallIcon(R.drawable.ic_notif)
                .setContentTitle("$rotulo: $titulo")
                .setContentText(texto.ifBlank { "Toque para ver no QG" })
                .setStyle(NotificationCompat.BigTextStyle().bigText(texto.ifBlank { "Toque para ver no QG" }))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build()
            NotificationManagerCompat.from(ctx).notify(id, n)
        }
    }
}

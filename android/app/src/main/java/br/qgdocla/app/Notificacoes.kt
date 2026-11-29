package br.qgdocla.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Monta as notificações do QG (avisos dos admins e lembretes de guerra). */
object Notificacoes {
    const val CANAL_AVISOS = "avisos"
    const val CANAL_GUERRA = "guerra"

    fun criarCanais(ctx: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CANAL_AVISOS, "Avisos do clã", NotificationManager.IMPORTANCE_DEFAULT)
            .apply { description = "Avisos e eventos publicados pelos admins do QG" })
        nm.createNotificationChannel(NotificationChannel(CANAL_GUERRA, "Guerra ⚔️", NotificationManager.IMPORTANCE_HIGH)
            .apply { description = "Início e resultado da guerra, Liga, ataque livre e reta final" })
    }

    fun mostrar(ctx: Context, id: Int, canal: String, titulo: String, texto: String, rota: String, resumo: String? = null) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        criarCanais(ctx)
        val abrir = Intent(ctx, MainActivity::class.java)
            .setData(Uri.parse(BuildConfig.SITE_URL + rota))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(ctx, id, abrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = NotificationCompat.Builder(ctx, canal)
            .setSmallIcon(if (canal == CANAL_GUERRA) R.drawable.ic_guerra else R.drawable.ic_notif)
            .setLargeIcon(BitmapFactory.decodeResource(ctx.resources, R.mipmap.ic_launcher))
            .setColor(ContextCompat.getColor(ctx, R.color.acento))
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto).also { if (resumo != null) it.setSummaryText(resumo) })
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setCategory(if (canal == CANAL_GUERRA) NotificationCompat.CATEGORY_REMINDER else NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(if (canal == CANAL_GUERRA) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
        NotificationManagerCompat.from(ctx).notify(id, b.build())
    }
}

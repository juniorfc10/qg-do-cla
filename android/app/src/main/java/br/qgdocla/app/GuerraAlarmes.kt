package br.qgdocla.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * Lembretes de guerra, 20 min antes de cada momento:
 *  ⚔️ início da batalha · 🔓 ataque livre (faltando 3 h) · ⏰ reta final (faltando 1 h)
 * O AvisosWorker agenda os alarmes com os horários das guerras; na hora, o GuerraReceiver
 * confere a guerra de novo (se ainda está valendo e quantos ataques a pessoa tem) e notifica.
 */
object GuerraAlarmes {
    private const val MIN = 60_000L
    private const val ANTES = 20 * MIN

    /** Clã secundário: na Liga, a regra é guerra espelho */
    const val CLA_ESPELHO = "#22V989PL8"

    enum class Tipo { INICIO, LIVRE, FINAL }

    fun parse(iso: String?): Long? {
        if (iso.isNullOrBlank() || iso == "null") return null
        val limpo = iso.replace(Regex("\\.\\d+"), "").replace(" ", "T").let { if (it.endsWith("Z")) it.dropLast(1) + "+00:00" else it }
        return runCatching { SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).parse(limpo)?.time }.getOrNull()
    }

    /** Agenda (ou reagenda) os lembretes das guerras de preparação/batalha. */
    fun agendar(ctx: Context, guerras: JSONArray) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val agora = System.currentTimeMillis()
        for (i in 0 until guerras.length()) {
            val w = guerras.getJSONObject(i)
            val id = w.optString("id")
            val inicio = parse(w.optString("start_time"))
            val fim = parse(w.optString("end_time"))
            val cwl = w.optString("war_type") == "cwl"
            val momentos = buildList {
                if (inicio != null && w.optString("state") == "preparation") add(Tipo.INICIO to inicio - ANTES)
                // na Liga também avisa faltando 3 h (sem ataque livre, mas é a guerra que mais importa)
                if (fim != null) add(Tipo.LIVRE to fim - 3 * 60 * MIN - ANTES)
                if (fim != null) add(Tipo.FINAL to fim - 60 * MIN - ANTES)
            }
            for ((tipo, quando) in momentos) {
                if (quando < agora - 5 * MIN) continue          // já passou
                val intent = Intent(ctx, GuerraReceiver::class.java)
                    .putExtra("war", id).putExtra("tipo", tipo.name)
                    .putExtra("oponente", w.optString("opponent_name"))
                    .putExtra("cla", w.optString("clan_tag")).putExtra("cwl", cwl)
                val pi = PendingIntent.getBroadcast(ctx, (id + tipo.name).hashCode(), intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, maxOf(quando, agora + 5_000), pi)
            }
        }
    }

    /** Busca as guerras em andamento (do clã da pessoa, se a vila estiver ligada) e agenda. */
    fun atualizar(ctx: Context) {
        val (s, token) = Sessao.token(ctx)
        val base = s.getString("url"); val anon = s.getString("anon")
        val clan = meuCla(ctx, base, anon, token)
        val filtroCla = if (clan != null) "&clan_tag=eq.${URLEncoder.encode(clan, "UTF-8")}" else ""
        val (code, body) = Sessao.http("$base/rest/v1/wars?select=id,clan_tag,opponent_name,state,start_time,end_time,war_type" +
            "&state=in.(preparation,inWar)$filtroCla", anon, token, null)
        if (code in 200..299) agendar(ctx, JSONArray(body))
    }

    /** Tag e clã da vila ligada à conta (null se a pessoa ainda não ligou a vila). */
    fun minhaTag(ctx: Context, base: String, anon: String, token: String): String? {
        val email = Sessao.ler(ctx)?.optString("email") ?: return null
        val (c, b) = Sessao.http("$base/rest/v1/members_access?select=player_tag&email=eq.${URLEncoder.encode(email, "UTF-8")}", anon, token, null)
        if (c !in 200..299) return null
        return JSONArray(b).optJSONObject(0)?.optString("player_tag")?.takeIf { it.isNotBlank() && it != "null" }
    }

    private fun meuCla(ctx: Context, base: String, anon: String, token: String): String? {
        val tag = minhaTag(ctx, base, anon, token) ?: return null
        val (c, b) = Sessao.http("$base/rest/v1/players?select=clan_tag&tag=eq.${URLEncoder.encode(tag, "UTF-8")}", anon, token, null)
        if (c !in 200..299) return null
        return JSONArray(b).optJSONObject(0)?.optString("clan_tag")?.takeIf { it.isNotBlank() && it != "null" }
    }
}

class GuerraReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val pendente = goAsync()
        Thread {
            try { notificar(ctx.applicationContext, intent) } catch (_: Exception) { } finally { pendente.finish() }
        }.start()
    }

    private fun notificar(ctx: Context, intent: Intent) {
        val warId = intent.getStringExtra("war") ?: return
        val tipo = runCatching { GuerraAlarmes.Tipo.valueOf(intent.getStringExtra("tipo") ?: "") }.getOrNull() ?: return
        var oponente = intent.getStringExtra("oponente").orEmpty()

        // Confere a guerra agora: se acabou ou mudou, não incomoda ninguém
        var restantes: Int? = null
        var naGuerra = true
        runCatching {
            val (s, token) = Sessao.token(ctx)
            val base = s.getString("url"); val anon = s.getString("anon")
            val id = URLEncoder.encode(warId, "UTF-8")
            val (c, b) = Sessao.http("$base/rest/v1/wars?select=state,opponent_name,attacks_per_member&id=eq.$id", anon, token, null)
            val w = if (c in 200..299) JSONArray(b).optJSONObject(0) else null
            if (w != null) {
                if (w.optString("state") == "warEnded") return
                oponente = w.optString("opponent_name", oponente)
                val tag = GuerraAlarmes.minhaTag(ctx, base, anon, token)
                if (tag != null) {
                    val (c2, b2) = Sessao.http("$base/rest/v1/war_members?select=attacks_used&war_id=eq.$id&side=eq.clan" +
                        "&player_tag=eq.${URLEncoder.encode(tag, "UTF-8")}", anon, token, null)
                    val m: JSONObject? = if (c2 in 200..299) JSONArray(b2).optJSONObject(0) else null
                    if (m == null) naGuerra = false
                    else restantes = (w.optInt("attacks_per_member", 2) - m.optInt("attacks_used", 0)).coerceAtLeast(0)
                }
            }
        }
        if (!naGuerra) return                                          // a pessoa não está escalada nessa guerra
        if (tipo != GuerraAlarmes.Tipo.INICIO && restantes == 0) return // já atacou tudo, sem cobrança 😉

        val cwl = intent.getBooleanExtra("cwl", false)
        val espelho = cwl && intent.getStringExtra("cla").equals(GuerraAlarmes.CLA_ESPELHO, ignoreCase = true)
        val regra = if (espelho) "\n🪞 Lembrando: na L.O.W a guerra é ESPELHO, a não ser que tenha acordo de troca de alvo entre os players!" else ""
        val contra = if (oponente.isNotBlank()) " contra $oponente" else ""
        val seus = when (restantes) {
            null -> ""
            1 -> "\n👉 Você ainda tem 1 ataque!"
            else -> "\n👉 Você ainda tem $restantes ataques!"
        }
        val (titulo, texto) = if (cwl) when (tipo) {
            GuerraAlarmes.Tipo.INICIO -> "🏆 Liga de Clãs: começa em 20 min!" to
                "A rodada da Liga$contra abre em 20 min 🔥\nCada ataque vale ouro: 1 ataque por guerreiro, então mira certa e exército no capricho! ⚔️💎$regra"
            GuerraAlarmes.Tipo.LIVRE -> "🏆 Liga: faltam 3h!" to
                "Daqui a 20 min faltam só 3 horas na rodada da Liga$contra ⏳\nAinda não atacou? Agora é a hora, o clã conta com você! 🛡️⭐$seus$regra"
            GuerraAlarmes.Tipo.FINAL -> "🚨 Liga: última hora!" to
                "Em 20 min falta 1 hora pra fechar a rodada da Liga$contra 😱\nAtaque perdido na Liga não volta, bora garantir as estrelas! 💥⭐⭐⭐$seus$regra"
        } else when (tipo) {
            GuerraAlarmes.Tipo.INICIO -> "⚔️ A guerra vai começar!" to
                "Em 20 min abre a batalha$contra 🔥\nPrepara o exército, confere os heróis e bora pra cima! 🛡️💪"
            GuerraAlarmes.Tipo.LIVRE -> "🔓 Ataque livre chegando!" to
                "Daqui a 20 min libera o ataque livre (faltando 3h)$contra 🎯\nJá separa o alvo e não deixa estrela na mesa! ⭐⭐⭐$seus"
            GuerraAlarmes.Tipo.FINAL -> "⏰ Reta final da guerra!" to
                "Em 20 min falta só 1 hora pra acabar$contra 😱\nCorre que ainda dá tempo de garantir as estrelas! 💥⭐$seus"
        }
        Notificacoes.mostrar(ctx, (warId + tipo.name).hashCode(), Notificacoes.CANAL_GUERRA, titulo, texto, "#/guerras", if (cwl) "QG do Clã · Liga de Clãs" else "QG do Clã · Guerra")
    }
}

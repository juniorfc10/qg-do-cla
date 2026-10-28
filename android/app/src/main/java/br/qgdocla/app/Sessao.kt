package br.qgdocla.app

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * Sessão do QG do Clã guardada no celular.
 * O site entrega a sessão pela ponte QGNative.setSession sempre que faz login ou renova o acesso;
 * assim o app confere os avisos novos em segundo plano.
 */
object Sessao {
    private const val PREFS = "qg"
    private const val KEY = "session"
    private const val KEY_NATIVA = "renovada_no_app"

    fun ler(ctx: Context): JSONObject? =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
            ?.let { runCatching { JSONObject(it) }.getOrNull() }

    /** Chamado pelo site. "null" apaga (logout). */
    fun salvarDoSite(ctx: Context, json: String?) {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        if (json.isNullOrBlank() || json == "null") p.remove(KEY) else p.putString(KEY, json)
        p.putBoolean(KEY_NATIVA, false).apply()
    }

    private fun salvarDoApp(ctx: Context, s: JSONObject) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY, s.toString()).putBoolean(KEY_NATIVA, true).apply()
    }

    /** Se o app renovou o acesso sozinho, o site precisa receber a sessão nova (o token antigo deixa de valer). */
    fun pendenteParaSite(ctx: Context): JSONObject? {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (!p.getBoolean(KEY_NATIVA, false)) return null
        p.edit().putBoolean(KEY_NATIVA, false).apply()
        return ler(ctx)
    }

    class Erro(msg: String) : Exception(msg)

    /** Devolve um token válido, renovando se estiver para vencer. Roda fora da thread principal. */
    fun token(ctx: Context): Pair<JSONObject, String> {
        val s = ler(ctx) ?: throw Erro("Abra o QG do Clã e entre uma vez.")
        val url = s.optString("url"); val anon = s.optString("anon")
        if (url.isBlank() || anon.isBlank()) throw Erro("Abra o QG do Clã uma vez.")
        val expira = s.optLong("expires_at", 0)
        if (expira - 60 > System.currentTimeMillis() / 1000) return s to s.getString("access_token")

        val (code, body) = http("$url/auth/v1/token?grant_type=refresh_token", anon, null,
            JSONObject().put("refresh_token", s.optString("refresh_token")).toString())
        if (code !in 200..299) throw Erro("Sua sessão expirou. Abra o QG do Clã e entre de novo.")
        val r = JSONObject(body)
        s.put("access_token", r.getString("access_token"))
        s.put("refresh_token", r.getString("refresh_token"))
        s.put("expires_at", System.currentTimeMillis() / 1000 + r.optLong("expires_in", 3600))
        salvarDoApp(ctx, s)
        return s to s.getString("access_token")
    }

    fun http(endereco: String, anon: String, bearer: String?, corpo: String?): Pair<Int, String> {
        val c = URL(endereco).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 15000; c.readTimeout = 30000
            c.setRequestProperty("apikey", anon)
            c.setRequestProperty("Authorization", "Bearer ${bearer ?: anon}")
            c.setRequestProperty("Content-Type", "application/json")
            if (corpo != null) {
                c.requestMethod = "POST"; c.doOutput = true
                c.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
            }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            val txt = stream?.bufferedReader()?.use(BufferedReader::readText) ?: ""
            return code to txt
        } finally { c.disconnect() }
    }
}

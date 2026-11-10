// QG do Clã — cadastro do próprio jogador e vínculo de tag.
// Confere na Supercell que o token de API do jogo pertence à tag (prova que a vila é da pessoa)
// e que a vila está em um dos clãs acompanhados.
//
// POST { acao: "cadastrar", usuario, senha, tag, token }   -> cria a conta (perfil Membro)
// POST { acao: "vincular", tag, token }  + Authorization    -> liga a tag à conta já logada
//   (token dispensado quando qg_ajustes.exigir_token = false)
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DEV = "https://developer.clashofclans.com";
const KEY_NAME = "qg-do-cla-cadastro";
const TAG_CHARS = new Set("0289PYLQGRJCUV");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (msg: string, status = 400) => json({ ok: false, erro: msg }, status);

function normTag(t: string): string {
  const clean = [...String(t || "").toUpperCase().replace(/O/g, "0")].filter((c) => TAG_CHARS.has(c)).join("");
  return clean ? "#" + clean : "";
}

// Login no site de desenvolvedores da Supercell (cookie da sessão)
async function devSession(): Promise<Record<string, string>> {
  const email = Deno.env.get("COC_EMAIL"), password = Deno.env.get("COC_PASSWORD");
  if (!email || !password) throw new Error("COC_EMAIL/COC_PASSWORD não configurados na função");
  const login = await fetch(`${DEV}/api/login`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  if (!login.ok) throw new Error("falha no login do developer.clashofclans.com");
  const raw = (login.headers as any).getSetCookie?.() ?? (login.headers.get("set-cookie") || "").split(/,(?=[^;]+=)/);
  const cookie = raw.map((c: string) => c.split(";")[0].trim()).filter(Boolean).join("; ");
  return { "Content-Type": "application/json", cookie };
}

// Chave para um IP (cria se não existir; chaves antigas com o mesmo nome e outro IP são trocadas)
async function keyFor(h: Record<string, string>, name: string, ip: string, revokeOld: boolean): Promise<string> {
  const keys = (await (await fetch(`${DEV}/api/apikey/list`, { method: "POST", headers: h, body: "{}" })).json()).keys || [];
  const ok = keys.find((k: any) => k.name === name && (k.cidrRanges || []).includes(ip));
  if (ok) return ok.key;
  if (revokeOld) for (const k of keys.filter((k: any) => k.name === name)) {
    await fetch(`${DEV}/api/apikey/revoke`, { method: "POST", headers: h, body: JSON.stringify({ id: k.id }) });
  }
  const r = await (await fetch(`${DEV}/api/apikey/create`, {
    method: "POST", headers: h,
    body: JSON.stringify({ name, description: "QG do Clã", cidrRanges: [ip], scopes: ["clash"] }),
  })).json();
  if (!r?.key?.key) throw new Error("não consegui criar a chave da API");
  return r.key.key;
}

const timed = (ms: number) => AbortSignal.timeout(ms);

// Confere o token na API oficial; se ela não responder, tenta pelo proxy da RoyaleAPI (IP fixo)
async function verificar(tag: string, token: string): Promise<{ ok: boolean; nome?: string }> {
  const h = await devSession();
  const rotas: [string, () => Promise<string>][] = [
    ["https://api.clashofclans.com/v1", async () => keyFor(h, KEY_NAME, (await (await fetch("https://api.ipify.org")).text()).trim(), true)],
    ["https://cocproxy.royaleapi.dev/v1", () => keyFor(h, "qg-do-cla-proxy", "45.79.218.79", false)],
  ];
  let ultimoErro: unknown = null;
  for (const [base, chave] of rotas) {
    try {
      const key = await chave();
      const r = await fetch(`${base}/players/${encodeURIComponent(tag)}/verifytoken`, {
        method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ token: String(token || "").trim() }), signal: timed(12000),
      });
      if (r.status === 404) return { ok: false };
      if (r.status >= 500 || r.status === 403 || r.status === 429) { ultimoErro = new Error(`API ${r.status}`); continue; }
      const j = await r.json().catch(() => ({}));
      return { ok: j.status === "ok" };
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro ?? new Error("API do jogo sem resposta");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erro("Use POST", 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  let b: any;
  try { b = await req.json(); } catch { return erro("Pedido inválido"); }

  const tag = normTag(b.tag);
  if (!tag) return erro("Informe a tag da sua vila (ex.: #QY8R9PVYV)");
  // Gestão → Identificação: o admin pode dispensar o token ao vincular a vila (cadastro de conta continua pedindo)
  const { data: aj } = await admin.from("qg_ajustes").select("exigir_token").eq("id", 1).maybeSingle();
  // token informado (mesmo quando dispensado) é sempre conferido: é o que libera admin para líder/colíder
  const exigirToken = b.acao !== "vincular" || aj?.exigir_token !== false || !!String(b.token || "").trim();
  if (exigirToken && !String(b.token || "").trim()) return erro("Informe o token de API do jogo");

  // a vila precisa estar em um dos clãs acompanhados
  const { data: pl } = await admin.from("players").select("tag,name,in_clan,clan_name,role").eq("tag", tag).maybeSingle();
  if (!pl || !pl.in_clan) return erro("Essa vila não está em nenhum dos clãs do QG. Se entrou agora, espere a próxima atualização (até 24 h).");

  const { data: dono } = await admin.from("members_access").select("email").eq("player_tag", tag).maybeSingle();

  try {
    if (b.acao === "vincular") {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await admin.auth.getUser(jwt);
      const email = u?.user?.email;
      if (!email) return erro("Entre na sua conta antes de vincular", 401);
      if (dono && dono.email.toLowerCase() !== email.toLowerCase()) return erro("Essa vila já está vinculada a outra conta. Se a conta é sua, entre nela (e-mail, usuário ou código).");
      if (exigirToken) {
        const v = await verificar(tag, b.token);
        if (!v.ok) return erro("Token inválido para essa tag. Gere um novo no jogo e tente de novo.");
      }
      const { data: acc } = await admin.from("members_access").select("email").eq("email", email).maybeSingle();
      if (!acc) return erro("Sua conta não tem acesso ao app", 403);
      await admin.from("members_access").update({ player_tag: tag, nome: pl.name, tag_verificada: exigirToken }).eq("email", email);
      const lider = ["leader", "coLeader"].includes(pl.role);
      return json({ ok: true, tag, nome: pl.name, lider, verificada: exigirToken });
    }

    // cadastrar
    const usuario = String(b.usuario || "").trim().toLowerCase();
    const senha = String(b.senha || "");
    if (!/^[a-z0-9._-]{3,24}$/.test(usuario)) return erro("Usuário inválido: use de 3 a 24 letras minúsculas, números, ponto, traço ou _");
    if (senha.length < 6) return erro("A senha precisa ter pelo menos 6 caracteres");
    if (dono) return erro("Essa vila já tem conta no app. Se esqueceu a senha, peça a um admin.");
    const email = `${usuario}@qg-do-cla.app`;
    const { data: ex } = await admin.from("members_access").select("email").eq("email", email).maybeSingle();
    if (ex) return erro("Esse usuário já existe, escolha outro");

    const v = await verificar(tag, b.token);
    if (!v.ok) return erro("Token inválido para essa tag. Gere um novo no jogo e tente de novo.");

    const { error: e1 } = await admin.auth.admin.createUser({
      email, password: senha, email_confirm: true, user_metadata: { username: usuario, tag },
    });
    if (e1) return erro(/already/i.test(e1.message) ? "Esse usuário já existe, escolha outro" : e1.message);
    const { error: e2 } = await admin.from("members_access").insert({
      email, username: usuario, nome: pl.name, player_tag: tag, is_admin: false, tag_verificada: true,
    });
    if (e2) return erro(e2.message);
    return json({ ok: true, usuario, nome: pl.name });
  } catch (e) {
    return erro(`Não consegui verificar agora: ${(e as Error).message}`, 502);
  }
});

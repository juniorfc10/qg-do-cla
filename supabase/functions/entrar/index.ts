// QG do Clã — entrar pelo link ou código que o admin mandou.
// POST { codigo } -> { ok, session: { access_token, refresh_token, expires_in, email } }
// POST { livre: true } -> entrada aberta: cria um visitante (perfil Membro, sem vila) e devolve a sessão
// O código vem do link https://.../#/e/CODIGO ou é digitado no app. Não envia e-mail nenhum.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, erro: "Use POST" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ ok: false, erro: "Pedido inválido" }, 400); }

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let email: string | null = null;

  if (b.livre === true) {
    // Acesso aberto pelo link do site: cada aparelho vira um "Visitante" até dizer qual é a vila dele
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    email = `m-${id}@qg-do-cla.app`;
    const senha = crypto.randomUUID() + crypto.randomUUID();
    const { error: eu } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { via: "livre" } });
    if (eu) return json({ ok: false, erro: eu.message }, 500);
    const { error: em } = await admin.from("members_access").insert({ email, nome: "Visitante", is_admin: false });
    if (em) return json({ ok: false, erro: em.message }, 500);
  } else {
    const codigo = String(b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (codigo.length !== 10) return json({ ok: false, erro: "Código inválido. Confira o link ou os 10 caracteres." }, 400);
    const { data, error } = await admin.rpc("use_access_code", { p_code: codigo });
    if (error) return json({ ok: false, erro: error.message }, 500);
    if (!data) {
      await sleep(800); // dificulta tentar códigos no chute
      return json({ ok: false, erro: "Link ou código inválido, ou desativado. Peça um novo ao admin do clã." }, 404);
    }
    email = data as string;
  }

  // Gera um login de uso único (sem enviar e-mail) e troca na hora por uma sessão
  const { data: g, error: e1 } = await admin.auth.admin.generateLink({ type: "magiclink", email: email! });
  const hash = g?.properties?.hashed_token;
  if (e1 || !hash) return json({ ok: false, erro: e1?.message || "Não consegui gerar o acesso" }, 500);
  const pub = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  const { data: v, error: e2 } = await pub.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
  if (e2 || !v?.session) return json({ ok: false, erro: e2?.message || "Não consegui abrir a sessão" }, 500);

  const s = v.session;
  return json({ ok: true, session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, email } });
});

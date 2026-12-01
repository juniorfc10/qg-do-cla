// Acesso a dados: Supabase (REST + Auth via fetch, sem bibliotecas) ou modo demonstração.
import { demoBackend } from "./demo.js";

const cfg = window.QG_CONFIG || {};
const DEMO = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || new URLSearchParams(location.search).has("demo");
const BASE = (cfg.SUPABASE_URL || "").replace(/\/$/, "");
const ANON = cfg.SUPABASE_ANON_KEY;
const SKEY = "qg.session";

const store = {
  get() { try { return JSON.parse(localStorage.getItem(SKEY)); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem(SKEY, JSON.stringify(v)) : localStorage.removeItem(SKEY); } catch { /* sem storage */ } },
};
let mem = store.get();

// O app Android guarda a sessão para conferir os avisos novos e notificar
function shareSession() {
  try { window.QGNative?.setSession(JSON.stringify(mem ? { ...mem, url: BASE, anon: ANON } : null)); } catch { /* */ }
}
if (BASE && ANON) shareSession();

function saveSession(d) {
  mem = {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (+d.expires_in || 3600),
    email: d.user?.email || d.email || mem?.email,
  };
  store.set(mem);
  try { localStorage.setItem("qg.tipo", /^m-/.test(mem.email || "") ? "visitante" : "conta"); } catch { /* */ }
  shareSession();
}

// ---------------------------------------------------------------------------
// Sessão que não cai: o acesso dura 1 h e é renovado sozinho com o refresh_token.
// Cuidados: (1) uma renovação por vez, inclusive entre abas (navigator.locks); (2) sempre usar o
// refresh_token mais novo (outra aba ou o app Android podem ter renovado antes) — usar um velho faz
// o Supabase derrubar a sessão; (3) falha de rede ou do servidor NÃO desloga; (4) se a sessão
// realmente acabar, entra de novo sozinho com o código pessoal guardado neste aparelho.
// ---------------------------------------------------------------------------
const CKEY = "qg.codigo";
const codigo = {
  get() { try { return localStorage.getItem(CKEY); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem(CKEY, v) : localStorage.removeItem(CKEY); } catch { /* */ } },
};
export class SemConexao extends Error {}
function sessaoDoApp() {
  try { const j = JSON.parse(window.QGNative?.getSession?.() || "null"); return j?.access_token ? j : null; } catch { return null; }
}
const valida = (s) => s && s.expires_at - 60 >= Date.now() / 1000;
/** Pega a sessão mais nova entre a memória, o armazenamento (outras abas) e o app Android. */
function maisNova() {
  const email = (mem?.email || "").toLowerCase();
  const cands = [store.get(), sessaoDoApp()].filter((x) => x?.refresh_token && (x.email || "").toLowerCase() === email);
  for (const c of cands) {
    if (c.refresh_token !== mem.refresh_token && (c.expires_at || 0) >= (mem.expires_at || 0)) {
      mem = { access_token: c.access_token, refresh_token: c.refresh_token, expires_at: c.expires_at, email: c.email || mem.email };
      store.set(mem);
    }
  }
}
const travar = (fn) => (navigator.locks?.request ? navigator.locks.request("qg-renova-sessao", fn) : fn());
let renovando = null;
async function renovar() {
  return travar(async () => {
    if (!mem) return false;
    maisNova();
    if (valida(mem)) return true;
    const tenta = (rt) => fetch(`${BASE}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }),
    });
    let r;
    try { r = await tenta(mem.refresh_token); }
    catch { throw new SemConexao("Sem conexão com o servidor. Tentando de novo…"); }
    if (r.ok) { saveSession(await r.json()); return true; }
    if (r.status >= 500 || r.status === 429) throw new SemConexao("O servidor não respondeu. Tentando de novo…");
    // recusado: talvez outra aba/o app tenham renovado nesse meio tempo
    const antes = mem.refresh_token;
    maisNova();
    if (mem.refresh_token !== antes) {
      if (valida(mem)) return true;
      try { r = await tenta(mem.refresh_token); } catch { throw new SemConexao("Sem conexão com o servidor."); }
      if (r.ok) { saveSession(await r.json()); return true; }
    }
    // a sessão acabou mesmo: entra de novo com o código guardado
    const c = codigo.get();
    if (c) {
      try { await entrarCom({ codigo: c }); return true; }
      catch (e) { if (e instanceof SemConexao) throw e; codigo.set(null); }
    }
    mem = null; store.set(null); shareSession();
    return false;
  });
}
async function token() {
  if (!mem) return null;
  if (valida(mem)) return mem.access_token;
  if (!renovando) renovando = renovar().finally(() => { setTimeout(() => { renovando = null; }, 0); });
  const ok = await renovando;
  return ok && mem ? mem.access_token : null;
}
async function entrarCom(body) {
  let r;
  try {
    r = await fetch(`${BASE}/functions/v1/entrar`, {
      method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch { throw new SemConexao("Sem conexão com o servidor."); }
  if (r.status >= 500) throw new SemConexao("O servidor não respondeu.");
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.erro || (r.status === 404 ? "Link ou código inválido" : `Erro ${r.status}`));
  saveSession(j.session);
  if (body.codigo) codigo.set(String(body.codigo).toUpperCase().replace(/[^A-Z0-9]/g, ""));
}
// mantém a sessão renovada: ao voltar para o app e a cada 10 min com a tela aberta
if (BASE && ANON && !DEMO) {
  const manter = () => { if (mem && !document.hidden && mem.expires_at - 600 < Date.now() / 1000) token().catch(() => {}); };
  document.addEventListener("visibilitychange", manter);
  window.addEventListener("focus", manter);
  window.addEventListener("online", manter);
  setInterval(manter, 10 * 60 * 1000);
  // outra aba renovou: usa a sessão dela
  window.addEventListener("storage", (e) => { if (e.key === SKEY && e.newValue && mem) maisNova(); });
}

export class SessaoExpirada extends Error {}

async function rest(path, { method = "GET", body, prefer, anon = false } = {}) {
  const tinha = !!mem;
  const t = anon ? null : await token();
  // a sessão caiu no meio: não mostra dados vazios como se estivesse tudo certo
  if (!anon && tinha && !t) { setTimeout(() => location.reload(), 1500); throw new SessaoExpirada("Sua sessão expirou. Entrando de novo…"); }
  // (falha de rede na renovação vira SemConexao e sobe como erro comum, sem deslogar)
  const headers = { apikey: ANON, Authorization: `Bearer ${t || ANON}`, "Content-Type": "application/json" };
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${BASE}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) {
    let msg = `${r.status}`;
    try { const j = await r.json(); msg = j.message || j.hint || msg; } catch { /* */ }
    throw new Error(msg);
  }
  if (r.status === 204) return null;
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

const q = encodeURIComponent;
const iso = (d) => new Date(d).toISOString();

const supabaseBackend = {
  isDemo: false,

  // ---------- autenticação ----------
  session: () => mem,
  handleRedirect() {
    const h = location.hash;
    if (!h.includes("access_token=")) return false;
    const p = new URLSearchParams(h.replace(/^#\/?/, ""));
    let email = null;
    try { email = JSON.parse(atob(p.get("access_token").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email; } catch { /* */ }
    saveSession({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: p.get("expires_in"), email });
    history.replaceState(null, "", location.pathname + location.search + "#/");
    return true;
  },
  async loginPassword(user, password) {
    const u = user.trim().toLowerCase();
    const email = u.includes("@") ? u : `${u}@qg-do-cla.app`;
    const r = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
      method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(/invalid/i.test(j.error_description || j.msg || j.message || "") ? "Usuário ou senha incorretos" : (j.msg || j.error_description || `Erro ${r.status}`));
    saveSession(j);
  },
  async changeMyPassword(password) {
    const t = await token();
    const r = await fetch(`${BASE}/auth/v1/user`, {
      method: "PUT", headers: { apikey: ANON, Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.msg || j.message || `Erro ${r.status}`); }
  },
  async sendLogin(email) {
    const redirect = location.origin + location.pathname;
    const r = await fetch(`${BASE}/auth/v1/otp?redirect_to=${q(redirect)}`, {
      method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ email, create_user: true }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.msg || j.message || j.error_description || `Erro ${r.status}`);
    }
  },
  async verifyCode(email, code) {
    const r = await fetch(`${BASE}/auth/v1/verify`, {
      method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "email", email, token: code.trim() }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.message || "Código inválido ou expirado");
    saveSession(j);
  },
  async logout() {
    const t = await token().catch(() => null);
    if (t) fetch(`${BASE}/auth/v1/logout`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${t}` } }).catch(() => {});
    mem = null; store.set(null); shareSession(); codigo.set(null);
  },
  async me() {
    const [member, admin, rows] = await Promise.all([
      rest("rpc/is_member", { method: "POST", body: {} }), rest("rpc/is_admin", { method: "POST", body: {} }),
      rest(`members_access?select=player_tag,username,nome&email=eq.${q(mem?.email || "")}`).catch(() => []),
    ]);
    const r = rows?.[0] || {};
    return { email: mem?.email, member: !!member, admin: !!admin, registered: (rows || []).length > 0, tag: r.player_tag || null, username: r.username || null, nome: r.nome || null };
  },
  async signup({ usuario, senha, tag, token }) {
    const r = await fetch(`${BASE}/functions/v1/cadastro`, {
      method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "cadastrar", usuario, senha, tag, token }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.erro || (r.status === 404 ? "O cadastro ainda não foi ativado pelo admin" : `Erro ${r.status}`));
    return j;
  },
  async linkLogin(codigo) { return this._entrar({ codigo }); },
  async guestLogin() { return this._entrar({ livre: true }); },
  async _entrar(body) { return entrarCom(body); },
  /** Sem sessão neste aparelho, mas com código guardado: entra sozinho. */
  async lembrar() { const c = codigo.get(); if (!c) return false; await entrarCom({ codigo: c }); return true; },
  /** Guarda o código pessoal neste aparelho para nunca precisar entrar de novo. */
  async guardarCodigo() {
    if (codigo.get() || /^m-/.test(mem?.email || "")) return;
    const c = await rest("rpc/my_access_code", { method: "POST", body: { p_novo: false } }).catch(() => null);
    if (c) codigo.set(c);
  },
  async linkTag({ tag, token: tk }) {
    const t = await token();
    const r = await fetch(`${BASE}/functions/v1/cadastro`, {
      method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "vincular", tag, token: tk }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.erro || `Erro ${r.status}`);
    return j;
  },

  async ajustesQG() { return (await rest("qg_ajustes?select=*&id=eq.1").catch(() => null))?.[0] || { exigir_token: true }; },
  salvarAjustesQG(patch) { return rest("qg_ajustes?id=eq.1", { method: "PATCH", body: { ...patch, updated_at: new Date().toISOString() } }); },

  // ---------- dados ----------
  clans() { return rest("clan?select=*&order=position.asc.nullslast,name.asc"); },
  async diag() {
    const out = { email: mem?.email || null, expira_em: mem ? new Date(mem.expires_at * 1000).toLocaleString("pt-BR") : null };
    const tenta = async (k, f) => { try { out[k] = await f(); } catch (e) { out[k] = "ERRO: " + e.message; } };
    await tenta("is_member", () => rest("rpc/is_member", { method: "POST", body: {} }));
    await tenta("is_admin", () => rest("rpc/is_admin", { method: "POST", body: {} }));
    await tenta("is_registered", () => rest("rpc/is_registered", { method: "POST", body: {} }));
    await tenta("minha_linha", async () => JSON.stringify(await rest(`members_access?select=email,is_admin,player_tag,nome&email=eq.${encodeURIComponent(mem?.email || "")}`)));
    await tenta("clas", async () => (await rest("clan?select=tag")).length);
    await tenta("ultima_coleta", async () => (await rest("collector_runs?select=finished_at&ok=eq.true&order=finished_at.desc&limit=1"))?.[0]?.finished_at || "nenhuma");
    try { out.app = window.QGNative ? "app Android" : "navegador"; out.sessao_app = JSON.parse(window.QGNative?.getSession?.() || "null")?.email || null; } catch { /* */ }
    out.agente = navigator.userAgent.match(/QGdoClaApp\/[\d.]+/)?.[0] || "-";
    return out;
  },
  refreshNow() { return rest("rpc/qg_atualizar_agora", { method: "POST", body: {} }); },
  async lastRun() { return (await rest("collector_runs?select=*&ok=eq.true&order=finished_at.desc&limit=1"))?.[0] || null; },
  players({ all = false, clan } = {}) {
    return rest(`players?select=*${all ? "" : "&in_clan=eq.true"}${clan ? `&clan_tag=eq.${q(clan)}` : ""}&order=th_level.desc,exp_level.desc`);
  },
  async player(tag) { return (await rest(`players?select=*&tag=eq.${q(tag)}`))?.[0] || null; },
  snapshots(tag) { return rest(`player_snapshots?select=*&player_tag=eq.${q(tag)}&order=snap_date.asc`); },
  wars({ from, to, types, clan, limit = 500 } = {}) {
    let p = `wars?select=*&order=start_time.desc.nullslast&limit=${limit}`;
    if (clan) p += `&clan_tag=eq.${q(clan)}`;
    if (types?.length) p += `&war_type=in.(${types.join(",")})`;
    if (from) p += `&start_time=gte.${q(iso(from))}`;
    if (to) p += `&start_time=lt.${q(iso(to))}`;
    return rest(p);
  },
  async war(id) {
    const [w, members, attacks] = await Promise.all([
      rest(`wars?select=*&id=eq.${q(id)}`),
      rest(`war_members?select=*&war_id=eq.${q(id)}&order=map_position.asc`),
      rest(`war_attacks?select=*&war_id=eq.${q(id)}&order=attack_order.asc`),
    ]);
    return { war: w?.[0] || null, members, attacks };
  },
  /** Ataques do nosso lado em várias guerras (com nome e CV de quem atacou) */
  async warAttacksMany(ids) {
    const out = { members: [], attacks: [], opps: [] };
    for (let i = 0; i < ids.length; i += 40) {
      const lst = `(${ids.slice(i, i + 40).map((x) => `"${String(x).replace(/"/g, '\\"')}"`).join(",")})`;
      const [m, a, f] = await Promise.all([
        this.restAll(`war_members?select=war_id,player_tag,name,th_level,map_position&side=eq.clan&war_id=in.${q(lst)}&order=war_id,player_tag`),
        this.restAll(`war_attacks?select=*&side=eq.clan&war_id=in.${q(lst)}&order=war_id,attacker_tag,defender_tag`),
        this.forcaMany(lst),
      ]);
      out.members.push(...(m || [])); out.attacks.push(...(a || [])); out.opps.push(...(f || []));
    }
    return out;
  },
  /** Força das bases (dos dois lados) nessas guerras; vazio se o banco ainda não tem a coluna */
  forcaMany(lst) {
    return this.restAll(`war_members?select=war_id,player_tag,side,th_level,map_position,forca,cv_efetivo&forca=not.is.null&war_id=in.${q(lst)}&order=war_id,player_tag`).catch(() => []);
  },
  /** Busca todas as linhas (o banco devolve no máximo 1000 por consulta) */
  async restAll(path) {
    const out = [];
    for (let off = 0; ; off += 1000) {
      const part = (await rest(`${path}&limit=1000&offset=${off}`)) || [];
      out.push(...part);
      if (part.length < 1000) return out;
    }
  },
  /** Ataques dos dois lados (para defesa) + membros do nosso lado, em várias guerras */
  async warDataMany(ids) {
    const out = { members: [], attacks: [], opps: [] };
    for (let i = 0; i < ids.length; i += 40) {
      const lst = `(${ids.slice(i, i + 40).map((x) => `"${String(x).replace(/"/g, '\\"')}"`).join(",")})`;
      const [m, a, f] = await Promise.all([
        this.restAll(`war_members?select=war_id,player_tag,name,th_level,map_position&side=eq.clan&war_id=in.${q(lst)}&order=war_id,player_tag`),
        this.restAll(`war_attacks?select=*&war_id=in.${q(lst)}&order=war_id,attacker_tag,defender_tag`),
        this.forcaMany(lst),
      ]);
      out.members.push(...(m || [])); out.attacks.push(...(a || [])); out.opps.push(...(f || []));
    }
    return out;
  },
  raidsRange(clan, from, to) {
    let p = `raid_members?select=clan_tag,start_time,player_tag,name,attacks,looted&start_time=gte.${q(iso(from))}&start_time=lt.${q(iso(to))}&order=start_time,player_tag`;
    if (clan) p += `&clan_tag=eq.${q(clan)}`;
    return this.restAll(p);
  },
  warStats({ from, to, types, clan = null }) {
    return rest("rpc/war_player_stats", { method: "POST", body: { p_from: iso(from), p_to: iso(to), p_types: types, p_clan: clan || null } });
  },
  async playerWarHistory(tag) {
    const W = "wars(id,war_type,start_time,opponent_name,clan_name,clan_tag,state,attacks_per_member)";
    const [attacks, defs, parts] = await Promise.all([
      rest(`war_attacks?select=*,${W}&attacker_tag=eq.${q(tag)}&side=eq.clan`),
      rest(`war_attacks?select=*,${W}&defender_tag=eq.${q(tag)}&side=eq.opponent`),
      rest(`war_members?select=war_id,attacks_used,th_level,map_position,${W}&player_tag=eq.${q(tag)}&side=eq.clan`),
    ]);
    return { attacks, defs, parts };
  },

  playerUpgrades(tag) { return rest(`player_upgrades?select=*&player_tag=eq.${q(tag)}&order=detected_at.desc&limit=2000`); },
  playerClanLog(tag) { return rest(`player_clan_log?select=*&player_tag=eq.${q(tag)}&order=first_seen.desc`); },

  async village(tag) { return (await rest(`village_exports?select=*&player_tag=eq.${q(tag)}`))?.[0] || null; },
  async saveVillage(tag, data) {
    const exported_at = new Date((data.timestamp ? data.timestamp * 1000 : Date.now())).toISOString();
    const r = await rest("village_exports?on_conflict=player_tag", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { player_tag: tag, data, exported_at, saved_at: new Date().toISOString(), saved_by: mem?.email } });
    // histórico (fotos do progresso da vila); falhar aqui não atrapalha o salvamento
    rest("village_history?on_conflict=player_tag,exported_at", { method: "POST", prefer: "resolution=ignore-duplicates",
      body: { player_tag: tag, data, exported_at } }).catch(() => {});
    return r;
  },
  villageHistory(tag) { return rest(`village_history?select=exported_at,data&player_tag=eq.${q(tag)}&order=exported_at.asc&limit=60`); },

  // ---------- análise da conta / planejador / busca de tag ----------
  async tagLookup(tag) { return (await rest(`tag_lookups?select=*&tag=eq.${q(tag)}`))?.[0] || null; },
  requestTagLookup(tag) { return rest("rpc/request_tag_lookup", { method: "POST", body: { p_tag: tag } }); },
  async plan(tag) { return (await rest(`upgrade_plans?select=*&player_tag=eq.${q(tag)}`))?.[0] || null; },
  savePlan(tag, items) {
    return rest("upgrade_plans?on_conflict=player_tag", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { player_tag: tag, items, updated_at: new Date().toISOString(), updated_by: mem?.email } });
  },

  // ---------- plano de guerra / liga ----------
  async warPlan(id) { return (await rest(`war_plans?select=*&war_id=eq.${q(id)}`))?.[0] || null; },
  saveWarPlan(id, plan) {
    return rest("war_plans?on_conflict=war_id", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { war_id: id, ...plan, updated_at: new Date().toISOString(), updated_by: mem?.email } });
  },
  async cwlSeason(clan, season) {
    const ws = await rest(`wars?select=*&war_type=eq.cwl&cwl_season=eq.${q(season)}${clan ? `&clan_tag=eq.${q(clan)}` : ""}&order=cwl_round.asc`);
    if (!ws?.length) return { wars: [], members: [], attacks: [] };
    const ids = `(${ws.map((w) => `"${w.id.replace(/"/g, '\\"')}"`).join(",")})`;
    const [members, attacks, opps] = await Promise.all([
      this.restAll(`war_members?select=*&side=eq.clan&war_id=in.${q(ids)}&order=war_id,player_tag`),
      this.restAll(`war_attacks?select=*&side=eq.clan&war_id=in.${q(ids)}&order=war_id,attacker_tag,defender_tag`),
      this.forcaMany(ids),
    ]);
    return { wars: ws, members, attacks, opps };
  },
  async cwlSeasons(clan) {
    const r = await rest(`wars?select=cwl_season&war_type=eq.cwl${clan ? `&clan_tag=eq.${q(clan)}` : ""}&order=cwl_season.desc&limit=400`);
    return [...new Set((r || []).map((x) => x.cwl_season).filter(Boolean))];
  },
  async bonusPolicy(clan) { return (await rest(`bonus_policy?select=*&clan_tag=eq.${q(clan)}`))?.[0] || null; },
  saveBonusPolicy(clan, policy) {
    return rest("bonus_policy?on_conflict=clan_tag", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { clan_tag: clan, policy, updated_at: new Date().toISOString(), updated_by: mem?.email } });
  },
  historicoPontuacao(clan) { return rest(`pontuacao_historico?select=*&clan_tag=eq.${q(clan)}&order=periodo.desc,modo.asc&limit=60`); },
  salvarHistorico(row) {
    return rest("pontuacao_historico?on_conflict=clan_tag,modo,periodo", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { ...row, salvo_em: new Date().toISOString(), salvo_por: mem?.email } });
  },
  apagarHistorico(clan, modo, periodo) { return rest(`pontuacao_historico?clan_tag=eq.${q(clan)}&modo=eq.${q(modo)}&periodo=eq.${q(periodo)}`, { method: "DELETE" }); },
  cwlGroups(clan) { return rest(`cwl_groups?select=*${clan ? `&clan_tag=eq.${q(clan)}` : ""}&order=season.desc&limit=12`); },

  // ---------- guias, taverna, feedback ----------
  guides() { return rest("guias?select=*&order=ordem.asc.nullslast,titulo.asc"); },
  saveGuide(g) {
    return rest("guias?on_conflict=slug", { method: "POST", prefer: "resolution=merge-duplicates",
      body: { ...g, updated_at: new Date().toISOString(), updated_by: mem?.email } });
  },
  deleteGuide(slug) { return rest(`guias?slug=eq.${q(slug)}`, { method: "DELETE" }); },
  chat() { return rest("chat_msgs?select=id,email,nome,body,created_at&order=created_at.desc&limit=100"); },
  sendChat(body) { return rest("rpc/chat_send", { method: "POST", body: { p_body: body } }); },
  deleteChat(id) { return rest(`chat_msgs?id=eq.${q(id)}`, { method: "DELETE" }); },
  sendFeedback({ tipo, mensagem }) { return rest("rpc/feedback_send", { method: "POST", body: { p_tipo: tipo, p_mensagem: mensagem } }); },
  feedbackList() { return rest("feedback?select=*&order=created_at.desc&limit=200"); },
  resolveFeedback(id) { return rest(`feedback?id=eq.${q(id)}`, { method: "PATCH", body: { resolvido: true } }); },

  // ---------- eventos ----------
  raids(clan, limit = 12) { return rest(`raid_seasons?select=*&clan_tag=eq.${q(clan)}&order=start_time.desc&limit=${limit}`); },
  raidMembers(clan, start) { return rest(`raid_members?select=*&clan_tag=eq.${q(clan)}&start_time=eq.${q(new Date(start).toISOString())}&order=looted.desc`); },
  capitalSnaps(clan) { return rest(`capital_snapshots?select=*&clan_tag=eq.${q(clan)}&order=snap_date.asc`); },
  gamesPoints(season, clan) { return rest(`games_points?select=*&season=eq.${q(season)}${clan ? `&clan_tag=eq.${q(clan)}` : ""}`); },
  gamesSeasons() { return rest("games_points?select=season&order=season.desc&limit=200").then((r) => [...new Set((r || []).map((x) => x.season))]); },
  avisos() { return rest("avisos?select=*&order=created_at.desc&limit=60"); },
  async addAviso(a) { return (await rest("avisos", { method: "POST", body: { ...a, created_by_email: mem?.email }, prefer: "return=representation" }))[0]; },
  deleteAviso(id) { return rest(`avisos?id=eq.${q(id)}`, { method: "DELETE" }); },

  // ---------- relatórios ----------
  reports() { return rest("reports?select=id,slug,title,subtitle,params,created_at,created_by_email,revoked&order=created_at.desc"); },
  async createReport(rep) {
    const rows = await rest("reports", { method: "POST", body: { ...rep, created_by_email: mem?.email }, prefer: "return=representation" });
    return rows[0];
  },
  revokeReport(id) { return rest(`reports?id=eq.${q(id)}`, { method: "PATCH", body: { revoked: true } }); },
  async publicReport(slug) { return (await rest("rpc/get_public_report", { method: "POST", body: { p_slug: slug }, anon: true }))?.[0] || null; },

  // ---------- bônus da liga ----------
  bonuses({ clan, player } = {}) {
    let p = "cwl_bonus?select=*&order=season.desc,created_at.desc";
    if (clan) p += `&clan_tag=eq.${q(clan)}`;
    if (player) p += `&player_tag=eq.${q(player)}`;
    return rest(p);
  },
  async addBonus(row) {
    return (await rest("cwl_bonus", { method: "POST", body: { ...row, created_by_email: mem?.email }, prefer: "return=representation" }))[0];
  },
  updateBonus(id, patch) { return rest(`cwl_bonus?id=eq.${q(id)}`, { method: "PATCH", body: patch }); },
  deleteBonus(id) { return rest(`cwl_bonus?id=eq.${q(id)}`, { method: "DELETE" }); },

  // ---------- acesso ----------
  access() { return rest("members_access?select=*&order=created_at.asc"); },
  links() { return rest("acesso_links?select=code,email,created_at,last_used_at,uses&revoked=eq.false&order=created_at.desc"); },
  adminCreateLink({ nome, isAdmin, playerTag }) { return rest("rpc/admin_create_link", { method: "POST", body: { p_nome: nome, p_is_admin: !!isAdmin, p_player_tag: playerTag || null } }); },
  adminNewLink(email) { return rest("rpc/admin_new_link", { method: "POST", body: { p_email: email } }); },
  adminRevokeLinks(email) { return rest("rpc/admin_revoke_links", { method: "POST", body: { p_email: email } }); },
  unclaimedPlayers() { return rest("rpc/unclaimed_players", { method: "POST", body: {} }); },
  // ---------- layouts do clã ----------
  layouts() { return rest("layouts?select=*,layout_votos(email)&order=created_at.desc&limit=300"); },
  createLayout(l) { return rest("rpc/layout_criar", { method: "POST", body: { p_th: l.th, p_tipo: l.tipo, p_titulo: l.titulo, p_link: l.link, p_imagem: l.imagem || null, p_notas: l.notas || null } }); },
  voteLayout(id) { return rest("rpc/layout_votar", { method: "POST", body: { p_id: id } }); },
  useLayout(id) { return rest("rpc/layout_usar", { method: "POST", body: { p_id: id } }).catch(() => {}); },
  deleteLayout(id) { return rest(`layouts?id=eq.${q(id)}`, { method: "DELETE" }); },
  async uploadLayoutImage(blob) {
    const t = await token();
    const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
    const r = await fetch(`${BASE}/storage/v1/object/layouts/${nome}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${t}`, "Content-Type": blob.type || "image/webp" }, body: blob });
    if (!r.ok) throw new Error("Não consegui enviar a foto (" + r.status + ")");
    return `${BASE}/storage/v1/object/public/layouts/${nome}`;
  },
  me_email() { return mem?.email || ""; },
  myAccessCode(novo = false) { return rest("rpc/my_access_code", { method: "POST", body: { p_novo: !!novo } }); },
  adminCreateUser({ username, password, isAdmin, nome, playerTag }) {
    return rest("rpc/admin_create_user", { method: "POST", body: { p_username: username, p_password: password, p_is_admin: !!isAdmin, p_nome: nome || null, p_player_tag: playerTag || null } });
  },
  adminSetPassword(email, password) { return rest("rpc/admin_set_password", { method: "POST", body: { p_email: email, p_password: password } }); },
  adminDeleteUser(email) { return rest("rpc/admin_delete_user", { method: "POST", body: { p_email: email } }); },
  addAccess(email, admin = false) { return rest("members_access", { method: "POST", body: { email: email.trim().toLowerCase(), is_admin: admin } }); },
  removeAccess(email) { return rest(`members_access?email=eq.${q(email)}`, { method: "DELETE" }); },
  setAdmin(email, admin) { return rest(`members_access?email=eq.${q(email)}`, { method: "PATCH", body: { is_admin: admin } }); },
};

export const api = DEMO ? demoBackend() : supabaseBackend;

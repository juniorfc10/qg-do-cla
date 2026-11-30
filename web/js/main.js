import { api } from "./api.js";
import { esc, ago, ICONS, spinner, toast } from "./ui.js";
import * as V from "./views.js";
import { eventos } from "./eventos.js";
import * as C from "./conta.js";
import * as G from "./guerra.js";
import { cwl } from "./cwl.js";
import { cwlBonus } from "./cwlbonus.js";
import { layouts } from "./layouts.js";
import * as K from "./comunidade.js";
import { overview } from "./painel.js";
import { melhores } from "./melhores.js";

const cfg = window.QG_CONFIG || {};
const APP = cfg.APP_NAME || "QG do Clã";
const root = document.getElementById("app");

const NAV = [
  ["#/", "Visão geral", ICONS.home, /^#\/?$/],
  ["#/guerras", "Guerras", ICONS.war, /^#\/guerra/],
  ["#/jogadores", "Jogadores", ICONS.users, /^#\/jogador/],
  ["#/melhores", "Os melhores", ICONS.trophy, /^#\/melhores/],
  ["#/eventos", "Eventos", ICONS.calendar, /^#\/eventos/],
  ["#/ferramentas", "Ferramentas", ICONS.tools, /^#\/(ferramentas|analise|planejador|equipamentos|comparar|plano-guerra|debrief|cwl|layouts|guias|taverna|feedback|ajustes)/],
  ["#/vila", "Minha vila", ICONS.castle, /^#\/vila/],
  ["#/bonus", "Bônus", ICONS.trophy, /^#\/bonus/],
  ["#/relatorios", "Relatórios", ICONS.doc, /^#\/relatorios/],
  ["#/acesso", "Gestão", ICONS.key, /^#\/acesso/],
];

let me = null;
let clans = [];
let lastRun = null;
const CKEY = "qg.clan";
let clanSel = (() => { try { return localStorage.getItem(CKEY) || ""; } catch { return ""; } })();
const selectedClan = () => clans.find((c) => c.tag === clanSel) || null;

// Páginas que só admins veem (membros ficam com visão geral, guerras e jogadores)
const ADMIN_ONLY = /^#\/(bonus|relatorios|acesso)/;

const ROUTES = [
  [/^#\/?$/, overview],
  [/^#\/melhores$/, melhores],
  [/^#\/guerras$/, V.wars],
  [/^#\/guerra\/(.+)$/, V.warDetail],
  [/^#\/jogadores$/, V.players],
  [/^#\/jogador\/(.+)$/, V.playerDetail],
  [/^#\/bonus$/, V.bonus],
  [/^#\/relatorios$/, V.reports],
  [/^#\/acesso$/, V.access],
  [/^#\/conta$/, V.account],
  [/^#\/eventos$/, eventos],
  [/^#\/vila$/, V.myVillage],
  [/^#\/vila\/(.+)$/, V.villageOf],
  [/^#\/ferramentas$/, K.ferramentas],
  [/^#\/analise$/, C.analiseIndex],
  [/^#\/analise\/(.+)$/, C.analise],
  [/^#\/planejador\/(.+)$/, C.planner],
  [/^#\/equipamentos\/(.+)$/, C.equipamentos],
  [/^#\/comparar(?:\/([^/]*)\/([^/]*))?$/, C.comparar],
  [/^#\/plano-guerra(?:\/(.+))?$/, G.planoGuerra],
  [/^#\/debrief\/(.+)$/, G.debrief],
  [/^#\/cwl$/, cwl],
  [/^#\/cwl-bonus(?:\/(liga|normal))?$/, cwlBonus],
  [/^#\/layouts$/, layouts],
  [/^#\/guias$/, K.guias],
  [/^#\/guias\/(.+)$/, K.guia],
  [/^#\/taverna$/, K.taverna],
  [/^#\/feedback$/, K.feedback],
  [/^#\/ajustes$/, K.ajustes],
];

const TKEY = "qg.tema";
function currentTheme() {
  const set = document.documentElement.dataset.theme;
  if (set) return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
const NEXT_THEME = { light: "dark", dark: "guerra", guerra: "vila", vila: "clash", clash: "light" };
function setTheme(next) {
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(TKEY, next); } catch { /* */ }
  route();
}
function toggleTheme() {
  const next = NEXT_THEME[currentTheme()] || "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(TKEY, next); } catch { /* */ }
  route();
}

function shell() {
  const hash = location.hash || "#/";
  const links = () => NAV.filter(([h]) => me?.admin || !ADMIN_ONLY.test(h))
    .map(([h, label, icon, re]) => `<a class="nav-link ${re.test(hash) ? "on" : ""}" href="${h}" data-label="${label}" aria-label="${label}">${icon}<span>${label}</span></a>`).join("");
  const themeIcon = { light: ICONS.moon, dark: ICONS.war, guerra: ICONS.castle, vila: ICONS.trophy, clash: ICONS.sun }[currentTheme()] || ICONS.moon;
  const initial = esc((me?.nome || me?.email || "?")[0].toUpperCase());
  return `
  <div class="app">
    <aside class="side">
      <a class="brand" href="#/" title="${esc(APP)}"><div class="brand-mark">QG</div><b>${esc(APP)}<small>${esc(selectedClan()?.name || (clans.length > 1 ? "Todos os clãs" : clans[0]?.name || ""))}</small></b></a>
      <nav class="side-nav">${links()}</nav>
      <div class="side-foot">
        <button class="icon-btn" data-act="theme" title="Trocar tema (claro, escuro, Clash)" aria-label="Trocar tema">${themeIcon}</button>
        ${api.isDemo ? "" : `<button class="icon-btn side-sair" data-act="logout" title="Sair da conta" aria-label="Sair da conta">${ICONS.logout}<span>Sair</span></button>`}
      </div>
    </aside>
    <main class="main">
      <div class="headbar">
        <div class="brand-mark mobile-only" style="width:36px;height:36px;font-size:13px">QG</div>
        ${clans.length > 1 ? `<div class="clan-switch seg" role="tablist" aria-label="Clã">
          ${clans.map((c, i) => `<button data-clan="${esc(c.tag)}" class="${clanSel === c.tag ? "on" : ""}"><span class="muted">${i === 0 ? "Principal" : "Secundário"}</span> ${esc(c.name)}</button>`).join("")}
          <button data-clan="all" class="${clanSel === "all" ? "on" : ""}">Ambos</button>
        </div>` : ""}
        <div class="updated">
          <button class="refresh" data-act="refresh" title="Buscar dados novos do jogo agora">Atualizado ${esc(ago(lastRun?.finished_at))} <span aria-hidden="true">⟳</span></button>
          <button class="icon-btn mobile-only" data-act="theme" aria-label="Trocar tema" style="width:36px;height:36px">${themeIcon}</button>
          <a class="user" href="#/conta" title="Minha conta"><div class="avatar">${initial}</div><div>${esc(me?.nome || me?.username || me?.email?.split("@")[0] || "")}<small>${me?.admin ? "Admin" : "Membro"}</small></div></a>
          ${api.isDemo ? "" : `<button class="icon-btn mobile-only" data-act="logout" aria-label="Sair da conta" title="Sair da conta" style="width:36px;height:36px">${ICONS.logout}</button>`}
          <a class="icon-btn mobile-only" href="#/conta" aria-label="Minha conta" style="width:36px;height:36px"><div class="avatar" style="width:30px;height:30px;font-size:12px">${initial}</div></a>
        </div>
      </div>
      ${batteryBanner()}
      ${villageBanner()}
      ${api.isDemo ? `<div class="demo-banner">Modo demonstração — dados fictícios. Ligue o Supabase em <b>config.js</b> para ver o seu clã.</div>` : ""}
      <div id="view">${spinner()}</div>
    </main>
    <nav class="bottom-nav ${NAV.filter(([h]) => me?.admin || !ADMIN_ONLY.test(h)).length > 5 ? "dense" : ""}">${links()}</nav>
  </div>`;
}

// Sem conexão: mantém a sessão e oferece tentar de novo (tenta sozinho quando a internet volta)
function semConexao(msg) {
  root.innerHTML = `<div class="login"><div class="box" style="max-width:440px"><div class="card stack" style="text-align:center">
    <h2 style="margin:0">Sem conexão</h2><div class="muted">${esc(msg || "Não consegui falar com o servidor.")} Você continua conectado ao QG.</div>
    <button class="btn primary" id="tentar">Tentar de novo</button></div></div></div>`;
  const de_novo = () => { me = null; route(); };
  root.querySelector("#tentar").addEventListener("click", de_novo);
  window.addEventListener("online", de_novo, { once: true });
}

// Lembrete de atualizar a exportação da vila (Ajustes → Lembrete)
let vexAt = undefined;
function villageBanner() {
  const days = K.reminderDays();
  if (!days || !me?.tag || vexAt === undefined || /^#\/vila/.test(location.hash)) return "";
  try { if (sessionStorage.getItem("qg.lembrete.fechado")) return ""; } catch { /* */ }
  const old = vexAt ? (Date.now() - new Date(vexAt)) / 864e5 : Infinity;
  if (old < days) return "";
  return `<div class="demo-banner" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <span>🏰 ${vexAt ? `Sua vila foi importada há ${Math.floor(old)} dias.` : "Importe a sua vila"} para a análise incluir construções, defesas e muros.</span>
    <a class="btn sm primary" href="#/vila">Atualizar vila</a><button class="btn sm ghost" data-act="lembrete-nao">Depois</button></div>`;
}

// No app Android: pede para liberar a bateria, senão o celular pode segurar as notificações
function batteryBanner() {
  try {
    if (!window.QGNative?.precisaLiberarBateria?.() || localStorage.getItem("qg.bateria") === "nao") return "";
  } catch { return ""; }
  return `<div class="demo-banner" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <span>🔔 Para os avisos e lembretes de guerra chegarem com o app fechado, libere o QG na economia de bateria.</span>
    <button class="btn sm primary" data-act="bateria">Liberar</button>
    <button class="btn sm ghost" data-act="bateria-nao">Agora não</button></div>`;
}

async function route() {
  const hash = location.hash || "#/";

  // Relatório público: não exige login
  const pub = hash.match(/^#\/r\/([\w-]+)/);
  if (pub) {
    root.innerHTML = spinner();
    return V.publicReport(root, pub[1]);
  }

  // Link de acesso: https://.../#/e/CODIGO (abre direto no app se estiver instalado)
  const ent = hash.match(/^#\/e\/([\w-]+)/);
  if (ent) {
    root.innerHTML = spinner();
    try {
      if (!api.isDemo) { await api.logout().catch(() => {}); await api.linkLogin(V.codeFrom(ent[1])); }
      me = null; history.replaceState(null, "", location.pathname + location.search + "#/");
      toast("Bem-vindo ao QG!");
      return route();
    } catch (e) {
      history.replaceState(null, "", location.pathname + location.search + "#/");
      return V.login(root, APP, e.message);
    }
  }

  // Diagnóstico: qg-do-cla.vercel.app/#/diag (sem depender de nada carregar)
  if (/^#\/diag/.test(hash)) {
    root.innerHTML = spinner();
    const d = await api.diag?.().catch((e) => ({ erro: e.message })) || { demo: true };
    root.innerHTML = `<div class="login"><div class="box" style="max-width:560px"><div class="card stack"><h2>Diagnóstico</h2>
      <pre style="white-space:pre-wrap;font-size:13px;margin:0">${esc(Object.entries(d).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join("\n"))}</pre>
      <a class="btn" href="#/">Voltar</a><a class="btn ghost sm" href="#/login">Tela de entrada</a></div></div></div>`;
    return;
  }

  // Tela de login só quando a pessoa pede (admin, código pessoal)
  if (/^#\/login/.test(hash)) return V.login(root, APP);

  // Acesso aberto: quem abre o site entra direto como visitante (cada aparelho tem a sua sessão)
  if (!api.isDemo && !api.session()) {
    // tem o código pessoal guardado neste aparelho: entra sozinho, sem pedir login
    try { if (await api.lembrar?.()) { me = null; return route(); } }
    catch (e) { if (/conex|servidor/i.test(e.message)) return semConexao(e.message); }
    // quem tinha conta (admin/usuário e senha/e-mail) e a sessão caiu volta para a tela de entrada
    let tipo = null; try { tipo = localStorage.getItem("qg.tipo"); } catch { /* */ }
    if (tipo === "conta") return V.login(root, APP, "Sua sessão expirou. Entre de novo.");
    root.innerHTML = spinner();
    try { await api.guestLogin(); me = null; }
    catch (e) { return V.login(root, APP, e.message); }
  }

  if (!me) {
    root.innerHTML = spinner();
    try {
      [me, clans, lastRun] = await Promise.all([api.me(), api.clans().catch(() => []), api.lastRun().catch(() => null)]);
      clans = clans || [];
      if (me?.tag && vexAt === undefined) api.village(me.tag).then((v) => { vexAt = v?.exported_at || null; }).catch(() => { vexAt = null; });
      if (clans.length < 2) clanSel = clans[0]?.tag || "all";
      else if (clanSel !== "all" && !clans.some((c) => c.tag === clanSel)) clanSel = clans[0].tag; // padrão: principal
    } catch (e) {
      // sem internet ou servidor fora do ar: NÃO desloga, só pede para tentar de novo
      if (api.session() && !/JWT|401|expir|sess/i.test(e.message)) return semConexao(e.message);
      await api.logout();
      return V.login(root, APP, "Sua sessão expirou. Entre de novo.");
    }
    if (me.member) api.guardarCodigo?.().catch(() => {});
    // Acesso livre: na primeira abertura, "Entrar" direto ou "Colocar a tag" (opcional)
    let viu = false; try { viu = !!localStorage.getItem("qg.entrada"); } catch { /* */ }
    if (me.member && !me.tag && !me.admin && !api.isDemo && !viu && !/^#\/identificar/.test(hash)) {
      const marcar = () => { try { localStorage.setItem("qg.entrada", "1"); } catch { /* */ } };
      return V.boasVindas(root, {
        entrar: () => { marcar(); route(); },
        tag: () => { marcar(); location.hash = "#/identificar"; },
      });
    }
    if (!me.member) {
      // entrou pelo site: precisa escolher a vila e confirmar com o token do jogo
      if (me.registered) return V.identify(root, () => { me = null; route(); });
      return V.noAccess(root, me.email);
    }
  }

  // Informar/trocar a vila a qualquer momento (opcional com acesso livre)
  if (/^#\/identificar/.test(hash)) {
    const fim = () => { me = null; location.hash = "#/"; route(); };
    return V.identify(root, fim, { pular: fim });
  }
  if (!me.admin && ADMIN_ONLY.test(hash)) { location.hash = "#/"; return; }
  root.innerHTML = shell();
  const view = document.getElementById("view");
  for (const [re, fn] of ROUTES) {
    const m = hash.match(re);
    if (m) {
      try {
        const clan = selectedClan();
        await fn(view, { params: m.slice(1).map((x) => (x == null ? x : decodeURIComponent(x))), me, clans, clan, clanTag: clan?.tag || null, lastRun });
      } catch (e) {
        console.error(e);
        view.innerHTML = `<div class="card"><b>Não consegui carregar.</b><div class="muted" style="margin-top:6px">${esc(e.message)}</div></div>`;
      }
      window.scrollTo(0, 0);
      return;
    }
  }
  location.hash = "#/";
}

document.addEventListener("click", async (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  const ct = e.target.closest("[data-clan]")?.dataset.clan;
  if (ct) {
    clanSel = ct;
    try { localStorage.setItem(CKEY, ct); } catch { /* */ }
    route();
    return;
  }
  if (act === "theme") { toggleTheme(); return; }
  const tset = e.target.closest("[data-set-theme]")?.dataset.setTheme;
  if (tset) { setTheme(tset); return; }
  if (act === "refresh") { refreshNow(); return; }
  if (act === "bateria") { window.QGNative?.liberarBateria?.(); return; }
  if (act === "lembrete-nao") { try { sessionStorage.setItem("qg.lembrete.fechado", "1"); } catch { /* */ } route(); return; }
  if (act === "bateria-nao") { try { localStorage.setItem("qg.bateria", "nao"); } catch { /* */ } route(); return; }
  if (act === "logout") {
    await api.logout();
    try { localStorage.removeItem("qg.entrada"); localStorage.removeItem("qg.tipo"); } catch { /* */ }
    me = null; location.hash = "#/"; route(); toast("Você saiu da conta");
  }
});

// Atualização: o botão pede uma coleta na hora; com o app aberto, confere a cada 2 min se chegou dado novo
let waiting = null;
async function checkNewData() {
  if (!me) return;
  const r = await api.lastRun().catch(() => null);
  if (r?.finished_at && r.finished_at !== lastRun?.finished_at) {
    lastRun = r;
    if (waiting) { clearInterval(waiting); waiting = null; toast("Dados atualizados"); }
    const y = scrollY; await route(); scrollTo(0, y);
  }
}
async function refreshNow() {
  try {
    const r = await api.refreshNow();
    if (r && r.ok === false) { toast(`Já pedido há pouco. Tente em ${Math.ceil((r.espera_seg || 60) / 60)} min.`); return; }
    toast("Buscando no jogo… leva uns 2 min");
    clearInterval(waiting); let n = 0;
    waiting = setInterval(() => { if (++n > 15) { clearInterval(waiting); waiting = null; } checkNewData(); }, 20000);
  } catch (e) { toast("Não deu: " + e.message); }
}
setInterval(() => { if (!document.hidden) checkNewData(); }, 120000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkNewData(); });

// Acesso master (admin): Ctrl+Shift+D no navegador, ou 5 toques seguidos no escudo "QG" no celular.
// Só abre a tela de entrada; quem entra continua precisando do usuário e senha de admin.
function abrirMaster() { if (!/^#\/login/.test(location.hash)) location.hash = "#/login/admin"; }
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") { e.preventDefault(); abrirMaster(); }
});
let toques = [];
document.addEventListener("click", (e) => {
  if (!e.target.closest(".brand")) return;
  const t = Date.now(); toques = toques.filter((x) => t - x < 2500); toques.push(t);
  if (toques.length >= 5) { toques = []; e.preventDefault(); abrirMaster(); }
}, true);

window.addEventListener("hashchange", route);
document.title = APP;
if (api.handleRedirect()) toast("Login feito!");
route();

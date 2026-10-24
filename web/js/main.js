import { api } from "./api.js";
import { esc, ago, ICONS, spinner, toast } from "./ui.js";
import * as V from "./views.js";

const cfg = window.QG_CONFIG || {};
const APP = cfg.APP_NAME || "QG do Clã";
const root = document.getElementById("app");

const NAV = [
  ["#/", "Visão geral", ICONS.home, /^#\/?$/],
  ["#/guerras", "Guerras", ICONS.war, /^#\/guerra/],
  ["#/jogadores", "Jogadores", ICONS.users, /^#\/jogador/],
  ["#/relatorios", "Relatórios", ICONS.doc, /^#\/relatorios/],
  ["#/acesso", "Acesso", ICONS.key, /^#\/acesso/],
];

let me = null;
let clans = [];
let lastRun = null;
const CKEY = "qg.clan";
let clanSel = (() => { try { return localStorage.getItem(CKEY) || ""; } catch { return ""; } })();
const selectedClan = () => clans.find((c) => c.tag === clanSel) || null;

const ROUTES = [
  [/^#\/?$/, V.overview],
  [/^#\/guerras$/, V.wars],
  [/^#\/guerra\/(.+)$/, V.warDetail],
  [/^#\/jogadores$/, V.players],
  [/^#\/jogador\/(.+)$/, V.playerDetail],
  [/^#\/relatorios$/, V.reports],
  [/^#\/acesso$/, V.access],
];

function shell() {
  const hash = location.hash || "#/";
  const links = (cls) => NAV.filter(([h]) => h !== "#/acesso" || me?.admin)
    .map(([h, label, icon, re]) => `<a class="nav-link ${re.test(hash) ? "on" : ""}" href="${h}">${icon}<span>${label}</span></a>`).join("");
  return `
  <div class="app">
    <aside class="side">
      <div class="brand"><div class="brand-mark">QG</div><b>${esc(APP)}</b></div>
      ${links()}
      <div class="side-foot">
        <div>Atualizado ${esc(ago(lastRun?.finished_at))}</div>
        <div>${esc(me?.email || "")}</div>
        ${api.isDemo ? "" : `<button class="btn sm ghost" data-act="logout" style="justify-content:flex-start;padding-left:0">Sair</button>`}
      </div>
    </aside>
    <main class="main">
      <div class="mobile-brand"><div class="brand-mark" style="width:28px;height:28px;font-size:15px">QG</div><b style="font:700 18px var(--font-display)">${esc(APP)}</b>
        <span class="muted" style="margin-left:auto;font-size:12px">Atualizado ${esc(ago(lastRun?.finished_at))}</span></div>
      ${api.isDemo ? `<div class="demo-banner">Modo demonstração — dados fictícios. Ligue o Supabase em <b>config.js</b> para ver o seu clã.</div>` : ""}
      ${clans.length > 1 ? `<div class="clan-switch seg" role="tablist" aria-label="Clã">
        ${clans.map((c, i) => `<button data-clan="${esc(c.tag)}" class="${clanSel === c.tag ? "on" : ""}"><span class="muted">${i === 0 ? "Principal" : "Secundário"}</span> ${esc(c.name)}</button>`).join("")}
        <button data-clan="all" class="${clanSel === "all" ? "on" : ""}">Ambos</button>
      </div>` : ""}
      <div id="view">${spinner()}</div>
    </main>
    <nav class="bottom-nav">${links()}</nav>
  </div>`;
}

async function route() {
  const hash = location.hash || "#/";

  // Relatório público: não exige login
  const pub = hash.match(/^#\/r\/([\w-]+)/);
  if (pub) {
    root.innerHTML = spinner();
    return V.publicReport(root, pub[1]);
  }

  if (!api.isDemo && !api.session()) return V.login(root, APP);

  if (!me) {
    root.innerHTML = spinner();
    try {
      [me, clans, lastRun] = await Promise.all([api.me(), api.clans().catch(() => []), api.lastRun().catch(() => null)]);
      clans = clans || [];
      if (clans.length < 2) clanSel = clans[0]?.tag || "all";
      else if (clanSel !== "all" && !clans.some((c) => c.tag === clanSel)) clanSel = clans[0].tag; // padrão: principal
    } catch (e) {
      await api.logout();
      return V.login(root, APP, "Sua sessão expirou. Entre de novo.");
    }
    if (!me.member) return V.noAccess(root, me.email);
  }

  root.innerHTML = shell();
  const view = document.getElementById("view");
  for (const [re, fn] of ROUTES) {
    const m = hash.match(re);
    if (m) {
      try {
        const clan = selectedClan();
        await fn(view, { params: m.slice(1).map(decodeURIComponent), me, clans, clan, clanTag: clan?.tag || null, lastRun });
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
  if (act === "logout") { await api.logout(); me = null; location.hash = "#/"; route(); }
});

window.addEventListener("hashchange", route);
document.title = APP;
if (api.handleRedirect()) toast("Login feito!");
route();

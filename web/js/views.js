import { api } from "./api.js";
import {
  esc, n0, n1, n2, pct, dur, date, dateTime, ago, th, typeChip, result, starsHtml, toast, spinner, empty,
  ROLE_LABEL, HERO_LABEL, HERO_SHORT, TYPE_LABEL, nome, unitIcon, thImg,
} from "./ui.js";
import { barChart, lineChart, stackBar } from "./charts.js";
import { warSummary, thDistribution, heroPct, troopPct, periodRange, PERIOD_LABEL } from "./stats.js";
import { renderVillage, parseExport } from "./village.js";
import { scoreSeason, politicaPara, nomePolitica as PRESETS_NOME } from "./cwlbonus.js";
import { leagueTable } from "./cwl.js";

const ALL_TYPES = ["normal", "friendly", "cwl"];
const STAR_COLORS = ["var(--ruim)", "var(--sol-t)", "var(--sol-f)"];

// =====================================================================
// Login
// =====================================================================
export function login(root, app, msg = "") {
  let email = "";
  const inApp = /QGdoClaApp/.test(navigator.userAgent);
  const render = (step, info = msg) => {
    root.innerHTML = `
    <div class="login"><div class="box">
      <div class="brand"><div class="brand-mark">QG</div><b>${esc(app)}</b></div>
      <div class="card stack">
        ${step === "link" ? `
          <div><h2>Entrar com código</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Para quem tem um código pessoal (ou link) do QG. Para só ver o clã, não precisa: é só voltar.</div></div>
          <form id="f" class="stack">
            <div class="field"><label for="lc">Link ou código</label><input id="lc" class="input" required autocapitalize="characters" autocomplete="one-time-code" spellcheck="false" placeholder="ex.: K7M2Q-X9PRT"></div>
            <button class="btn primary" type="submit">Entrar</button>
          </form>
          <a class="btn ghost sm" href="#/" onclick="try{localStorage.removeItem('qg.tipo')}catch(e){}" style="justify-self:center">Voltar sem entrar</a>
          <button class="btn ghost sm" type="button" id="toSenha" style="justify-self:center">Entrar com usuário e senha</button>` : step === "senha" ? `
          <div><h2>Entrar</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Use o usuário e a senha que o admin do clã cadastrou para você.</div></div>
          <form id="f" class="stack">
            <div class="field"><label for="us">Usuário ou e-mail</label><input id="us" class="input" required autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="seu.usuario ou seu@email.com"></div>
            <div class="field"><label for="pw">Senha</label><input id="pw" class="input" type="password" required autocomplete="current-password" placeholder="••••••"></div>
            <button class="btn primary" type="submit">Entrar</button>
          </form>
          <div style="display:grid;gap:4px;justify-items:center">
            <button class="btn sm" type="button" id="toLink">Entrar com link ou código</button>
            <button class="btn ghost sm" type="button" id="toEmail">Entrar com código por e-mail</button>
          </div>` : step === "cadastro" ? `
          <div><h2>Criar conta</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Para jogadores dos clãs do QG. O token prova que a vila é sua.</div></div>
          <form id="f" class="stack">
            <div class="field"><label for="ct">Tag da sua vila</label><input id="ct" class="input" required autocapitalize="characters" spellcheck="false" placeholder="#9QLYV2R0"></div>
            <div class="field"><label for="ck">Token de API do jogo</label><input id="ck" class="input" required autocapitalize="none" spellcheck="false" placeholder="ex.: abc12def">
              <small class="muted">No jogo: Configurações → Mais configurações → Token de API → Mostrar. O token muda de tempos em tempos; use o que aparece agora.</small></div>
            <div class="grid g2" style="gap:12px">
              <div class="field"><label for="cu">Usuário</label><input id="cu" class="input" required autocapitalize="none" spellcheck="false" placeholder="seu.usuario" autocomplete="username"></div>
              <div class="field"><label for="cp">Senha</label><input id="cp" class="input" type="password" required minlength="6" autocomplete="new-password" placeholder="mín. 6"></div>
            </div>
            <button class="btn primary" type="submit">Criar conta</button>
          </form>
          <button class="btn ghost sm" type="button" id="toSenha" style="justify-self:center">Já tenho conta</button>` : step === "email" ? `
          <div><h2>Código por e-mail</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Para quem entra com e-mail (admins). Você recebe um código no e-mail.</div></div>
          <form id="f" class="stack">
            <div class="field"><label for="em">E-mail</label><input id="em" class="input" type="email" required autocomplete="email" placeholder="seu@email.com" value="${esc(email)}"></div>
            <button class="btn primary" type="submit">Enviar código</button>
          </form>
          <button class="btn ghost sm" type="button" id="toSenha" style="justify-self:center">Voltar para usuário e senha</button>` : `
          <div><h2>Confira seu e-mail</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Mandamos para <b class="ink2">${esc(email)}</b>. Digite o código de 6 dígitos (ou toque no link do e-mail).</div></div>
          <form id="f" class="stack">
            <div class="field"><label for="cd">Código</label><input id="cd" class="input num" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" required></div>
            <button class="btn primary" type="submit">Entrar</button>
          </form>
          <button class="btn ghost sm" type="button" id="toSenha" style="justify-self:center">Voltar para usuário e senha</button>`}
        ${info ? `<div class="${/incorret|inválid|erro|não|já|falt|inform/i.test(info) ? "bad-txt" : "muted"}" style="font-size:13px">${esc(info)}</div>` : ""}
      </div>
      ${inApp ? "" : `<a class="btn ghost" href="app/qg-do-cla.apk" style="justify-self:center">Baixar o app para Android</a>`}
    </div></div>`;
    root.querySelector("#toEmail")?.addEventListener("click", () => render("email", ""));
    root.querySelector("#toLink")?.addEventListener("click", () => render("link", ""));
    root.querySelector("#toCad")?.addEventListener("click", () => render("cadastro", ""));
    root.querySelector("#toSenha")?.addEventListener("click", () => render("senha", ""));
    const f = root.querySelector("#f");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        if (step === "link") {
          await api.linkLogin(codeFrom(f.querySelector("#lc").value));
          location.hash = "#/"; location.reload();
        } else if (step === "cadastro") {
          const usuario = f.querySelector("#cu").value.trim().toLowerCase(), senha = f.querySelector("#cp").value;
          await api.signup({ usuario, senha, tag: f.querySelector("#ct").value, token: f.querySelector("#ck").value });
          await api.loginPassword(usuario, senha);
          location.hash = "#/vila"; location.reload();
        } else if (step === "senha") {
          await api.loginPassword(f.querySelector("#us").value, f.querySelector("#pw").value);
          location.hash = "#/"; location.reload();
        } else if (step === "email") {
          email = f.querySelector("#em").value.trim();
          await api.sendLogin(email);
          render("code", "");
        } else {
          await api.verifyCode(email, f.querySelector("#cd").value);
          location.hash = "#/"; location.reload();
        }
      } catch (err) {
        btn.disabled = false;
        render(step, err.message);
      }
    });
  };
  let tipo = null; try { tipo = localStorage.getItem("qg.tipo"); } catch { /* */ }
  render(tipo === "conta" || /^#\/login\/admin/.test(location.hash) ? "senha" : "link");
}

/** Aceita o link inteiro (https://.../#/e/CODIGO) ou só o código, com ou sem traço. */
export function codeFrom(text) {
  const t = String(text || "").trim();
  const m = t.match(/#\/e\/([A-Za-z0-9-]+)/);
  return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
export const fmtCode = (c) => (c && c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c || "");
export const linkOf = (c) => `${location.origin}${location.pathname}#/e/${c}`;

/** Entrada pelo site: obrigatório escolher a vila e provar com o token de API do jogo */
let pularAtual = null, pularLigado = false;
export async function identify(root, done, { pular } = {}) {
  root.innerHTML = spinner();
  const [list, aj] = await Promise.all([api.unclaimedPlayers().catch(() => []), api.ajustesQG?.().catch(() => null)]);
  const exigir = aj?.exigir_token !== false;
  const byClan = new Map();
  for (const p of list) { const k = p.clan_name || "Clã"; if (!byClan.has(k)) byClan.set(k, []); byClan.get(k).push(p); }
  const normTag = (t) => { const c = String(t || "").toUpperCase().replace(/O/g, "0").replace(/[^0289PYLQGRJCUV]/g, ""); return c ? "#" + c : ""; };
  const frame = (inner) => `<div class="login"><div class="box" style="max-width:520px">
    <div class="brand"><div class="brand-mark">QG</div><b>QG do Clã</b></div>
    <div class="card stack">${inner}</div>
    ${pular ? `<button class="btn ghost sm" type="button" id="pular" style="justify-self:center">Entrar sem informar a vila</button>` : ""}
    <a class="btn ghost sm" href="#/login/admin" style="justify-self:center">Já tenho conta: entrar com e-mail, usuário ou código</a>
    ${/QGdoClaApp/.test(navigator.userAgent) ? "" : `<a class="btn" href="app/qg-do-cla.apk" style="justify-self:center">📥 Baixar o app para Android</a>`}</div></div>`;
  pularAtual = pular;
  if (!pularLigado) { pularLigado = true; root.addEventListener("click", (e) => { if (e.target.closest("#pular")) pularAtual?.(); }); }

  const pick = (msg = "") => {
    root.innerHTML = frame(`
      <div><h2>Qual é a sua vila? 👋</h2><div class="muted" style="font-size:13.5px;margin-top:4px">Digite a tag da sua vila ou escolha na lista.${exigir ? " No próximo passo você confirma com o token do jogo, assim ninguém entra no seu lugar." : ""}</div></div>
      <form id="tagf" class="tag-entrar">
        <input class="input" id="tg" required autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="Tag da sua vila, ex.: #2URLQC8V2" aria-label="Tag da sua vila">
        <button class="btn primary" type="submit">Entrar</button>
      </form>
      ${msg ? `<div class="bad-txt" style="font-size:13px">${esc(msg)}</div>` : ""}
      <div class="sec-h" style="margin:4px 0 0"><b>Ou escolha a sua vila</b></div>
      <input class="input" id="qb" placeholder="Buscar pelo nome da vila" autocomplete="off">
      <div id="ql" style="max-height:46vh;overflow:auto;margin:0 -6px;padding:0 6px">${[...byClan].map(([c, ps]) => `<div class="sec-h" style="margin:12px 0 4px"><b>${esc(c)}</b></div>` +
        ps.map((p) => `<button class="who" data-tag="${esc(p.tag)}" data-name="${esc(p.name)}" data-th="${p.th_level}" data-role="${esc(p.role || "")}" data-n="${esc(p.name.toLowerCase())} ${esc(p.tag.toLowerCase())}" style="all:unset;box-sizing:border-box;width:100%;display:flex;gap:12px;align-items:center;padding:10px 8px;border-bottom:1px solid var(--borda);cursor:pointer">
          ${thImg(p.th_level, 34)}<div class="grow" style="min-width:0"><div class="title">${esc(p.name)}</div><div class="sub">${esc(p.tag)}${p.role ? ` · ${esc(ROLE_LABEL[p.role] || p.role)}` : ""}</div></div><span class="muted">›</span></button>`).join("")).join("")}</div>`);
    root.querySelector("#qb").addEventListener("input", (e) => {
      const t = e.target.value.trim().toLowerCase();
      root.querySelectorAll(".who").forEach((b) => { b.style.display = !t || b.dataset.n.includes(t) ? "flex" : "none"; });
    });
    root.querySelectorAll(".who").forEach((b) => b.addEventListener("click", () => confirmar(b.dataset)));
    root.querySelector("#tagf").addEventListener("submit", (e) => {
      e.preventDefault();
      const tag = normTag(root.querySelector("#tg").value);
      if (!tag) return pick("Tag inválida. Ela fica no seu perfil no jogo, embaixo do nome (ex.: #2URLQC8V2).");
      const p = list.find((x) => x.tag === tag);
      confirmar(p ? { tag, name: p.name, th: p.th_level, role: p.role } : { tag, name: tag, th: "" });
    });
  };

  const vincular = async (btn, { tag, name }, token, voltar) => {
    btn.disabled = true; btn.textContent = exigir ? "Conferindo com o jogo…" : "Entrando…";
    try {
      const r = await api.linkTag({ tag, token });
      toast(r.lider && r.verificada ? `Bem-vindo, ${r.nome || name}! Você tem acesso de admin. ⚔️` : `Bem-vindo, ${r.nome || name}! ⚔️`);
      done();
    }
    catch (err) { voltar(err.message); }
  };

  const confirmar = ({ tag, name, th, role }, msg = "") => {
    const lider = ["leader", "coLeader"].includes(role);
    const head = `<div style="display:flex;gap:12px;align-items:center">${th ? thImg(+th, 48) : ""}<div><h2 style="margin:0">${esc(name)}</h2><div class="muted num" style="font-size:13px">${esc(tag)}</div></div></div>`;
    const erro = msg ? `<div class="bad-txt" style="font-size:13px">${esc(msg)}</div>${/vinculada|tem conta/i.test(msg)
      ? `<a class="btn sm" href="#/login/admin" style="justify-self:start">Essa vila é minha: entrar na minha conta</a>` : ""}` : "";
    const back = `<button class="btn ghost sm" type="button" id="back" style="justify-self:center">← Não é essa vila</button>`;
    if (!exigir) {
      root.innerHTML = frame(`${head}<div class="muted" style="font-size:13.5px">É você? Ao entrar, o QG liga esta vila ao seu aparelho.</div>
        ${lider ? `<div class="demo-banner" style="margin:0;font-size:13px">Você é <b>${esc(ROLE_LABEL[role])}</b> no clã. Para ter o acesso de admin do QG, confirme com o <b>token de API</b> do jogo (Configurações → Mais configurações → Token de API). Sem o token, você entra como membro.</div>
          <input class="input" id="tk" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="Token do jogo (opcional)">` : ""}
        <button class="btn primary" id="ok">Entrar como ${esc(name)}</button>${erro}${back}`);
      root.querySelector("#back").addEventListener("click", () => pick());
      root.querySelector("#ok").addEventListener("click", (e) => vincular(e.currentTarget, { tag, name }, root.querySelector("#tk")?.value || "", (m) => confirmar({ tag, name, th, role }, m)));
      return;
    }
    root.innerHTML = frame(`${head}
      <div class="muted" style="font-size:13.5px">Para confirmar que a vila é sua, cole o <b>token de API</b> do jogo:</div>
      <ol class="steps"><li>No jogo, abra <b>Configurações → Mais configurações</b>.</li><li>Em <b>Token de API</b>, toque em <b>Mostrar</b> e copie.</li><li>Cole aqui. O token muda de tempos em tempos: use o que aparece agora.</li></ol>
      <form id="tf" class="stack">
        <input class="input" id="tk" required autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="ex.: abc12def">
        <button class="btn primary" type="submit">Confirmar minha vila</button>
      </form>${erro}${back}`);
    root.querySelector("#back").addEventListener("click", () => pick());
    root.querySelector("#tf").addEventListener("submit", (e) => {
      e.preventDefault();
      vincular(e.target.querySelector("button"), { tag, name }, root.querySelector("#tk").value, (m) => confirmar({ tag, name, th, role }, m));
    });
  };
  pick();
}

/** Abertura com acesso livre: entrar direto ou, se quiser, informar a vila. */
export function boasVindas(root, { entrar, tag }) {
  root.innerHTML = `<div class="login boas-vindas"><div class="box" style="max-width:460px">
    <div class="brand"><div class="brand-mark">QG</div><b>QG do Clã</b></div>
    <div class="card stack" style="text-align:center">
      <img src="img/vila/escudo.webp" alt="" style="width:96px;height:96px;object-fit:contain;justify-self:center;margin-top:-6px">
      <h2 style="margin:0">Bem-vindo ao QG</h2>
      <div class="muted" style="font-size:14px">Guerras, liga, jogadores e eventos do clã. Se quiser, informe a sua vila para ver os seus heróis e o seu desempenho em destaque.</div>
      <button class="btn primary" id="bvEntrar" style="font-size:18px;padding:14px">Entrar</button>
      <button class="btn" id="bvTag">Colocar a tag da minha vila</button>
      <a class="btn ghost sm" href="#/login/admin" style="justify-self:center">Já tenho conta: entrar com e-mail, usuário ou código</a>
    </div>
    ${/QGdoClaApp/.test(navigator.userAgent) ? "" : `<a class="btn ghost sm" href="app/qg-do-cla.apk" style="justify-self:center">📥 Baixar o app para Android</a>`}
  </div></div>`;
  root.querySelector("#bvEntrar").addEventListener("click", entrar);
  root.querySelector("#bvTag").addEventListener("click", tag);
}

export function noAccess(root, email) {
  root.innerHTML = `
  <div class="login"><div class="box"><div class="card stack">
    <h2>Acesso pendente</h2>
    <div class="ink2">Você entrou como <b>${esc(email)}</b>, mas esse e-mail ainda não foi liberado. Peça para um admin do clã adicionar você em <b>Acesso</b>.</div>
    <button class="btn" data-act="logout">Sair</button>
  </div></div></div>`;
}

// =====================================================================
// Visão geral
// =====================================================================
export async function overview(view, { clan, clans, clanTag }) {
  const { from, to } = periodRange("30");
  const now = new Date();
  const mFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const mTo = new Date(now.getTime() + 864e5);
  const mes = now.toLocaleDateString("pt-BR", { month: "long" });
  const [players, wars, stats, wars30, monthStats, cwlStats] = await Promise.all([
    api.players({ clan: clanTag }), api.wars({ limit: 8, clan: clanTag }),
    api.warStats({ from, to, types: ALL_TYPES, clan: clanTag }), api.wars({ from, to, clan: clanTag }),
    api.warStats({ from: mFrom, to: mTo, types: ALL_TYPES, clan: clanTag }),
    api.warStats({ from: mFrom, to: mTo, types: ["cwl"], clan: clanTag }),
  ]);
  const showClan = !clanTag && clans.length > 1;
  const sum = warSummary(wars30, stats);
  const dist = thDistribution(players);
  const avgTh = players.length ? players.reduce((a, p) => a + p.th_level, 0) / players.length : null;
  // Top 5 do mês: média de estrelas; desempate por destruição e depois pelo menor tempo.
  // Exige 4+ ataques quando já há histórico no mês; no começo da coleta aceita menos.
  const minAtk = monthStats.some((s) => s.attacks_used >= 4) ? 4 : 1;
  const top = monthStats.filter((s) => s.attacks_used >= minAtk && s.in_clan)
    .sort((a, b) => (b.avg_stars ?? 0) - (a.avg_stars ?? 0) || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0)
      || (a.avg_duration ?? 1e9) - (b.avg_duration ?? 1e9)).slice(0, 5);
  // Ranking da liga (CWL) do mês: total de estrelas, desempate por destruição média
  const cwlRank = cwlStats.filter((s) => s.attacks_available > 0)
    .sort((a, b) => b.stars - a.stars || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0) || (b.avg_stars ?? 0) - (a.avg_stars ?? 0));

  setTimeout(() => ligaAtual(view.querySelector("#ligaAtual"), clanTag || clans[0]?.tag, clans), 0);
  view.innerHTML = `
  <div class="stack">
    ${clan || clans.length < 2 ? clanHero(clan || clans[0], players.length)
      : `<div class="grid g2">${clans.map((c) => clanHero(c, players.filter((p) => p.clan_tag === c.tag).length, true)).join("")}</div>`}
    <div id="ligaAtual"></div>
    <div class="kpis">
      ${kpi("Membros", n0(players.length), `${dist.length} níveis de CV diferentes`)}
      ${kpi("CV médio", n1(avgTh), `Maior CV${dist[0]?.th ?? "—"} · ${dist[0]?.count ?? 0} jogador(es)`)}
      ${kpi("Guerras · 30 dias", n0(sum.wars), `${sum.wins}V · ${sum.losses}D · ${sum.ties}E`)}
      ${kpi("★ por ataque · 30 dias", n2(sum.avg_stars), `${pct(sum.triple_rate)} de triplas`)}
    </div>
    <div class="grid g3">
      <div class="card">
        <div class="card-h"><h3>Jogadores por CV</h3><span class="hint">membros atuais</span></div>
        <div id="thchart"></div>
      </div>
      <div class="card card-trofeu">
        <div class="card-h"><h3>Top 5 de ${esc(mes)}</h3><a class="hint" href="#/guerras">ranking completo →</a></div>
        <div class="list">
          ${top.length ? top.map((s, i) => `
            <a class="row" href="#/jogador/${encodeURIComponent(s.player_tag)}">
              <span class="medal m${i + 1}">${i + 1}</span>${th(s.th_level)}
              <div class="grow"><div class="title">${esc(s.name)}</div>
                <div class="sub">${s.attacks_used} ataques · ${pct(s.avg_destruction, 1)} · ${pct(s.triple_rate)} triplas${showClan && s.clan_name ? ` · <span class="clan-pill">${esc(s.clan_name)}</span>` : ""}</div></div>
              <div class="score">${n2(s.avg_stars)}<span class="muted" style="font-size:13px"> ★</span></div>
            </a>`).join("") : empty(`Sem ataques em ${mes} ainda`)}
        </div>
        <div class="muted" style="font-size:12px;margin-top:8px">Média de estrelas no mês (todas as guerras). Desempate: destruição, depois menor tempo.${minAtk > 1 ? ` Mínimo de ${minAtk} ataques.` : ""}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h3>Liga de clãs · ${esc(mes)}</h3><span class="hint">${cwlRank.length ? `${cwlRank.length} jogadores` : ""}</span></div>
      ${cwlRank.length ? `<div class="table-wrap"><table>
        <thead><tr><th class="r">#</th><th class="sticky-col">Jogador</th><th class="r">Ataques</th><th class="r">Estrelas</th><th class="r">★ média</th><th class="r">Destr. média</th><th class="r">Triplas</th><th class="r">Tempo</th></tr></thead>
        <tbody>${cwlRank.map((s, i) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(s.player_tag)}">
          <td class="r">${i < 3 ? `<span class="medal m${i + 1}">${i + 1}</span>` : `<span class="muted">${i + 1}</span>`}</td>
          <td class="sticky-col"><span class="pname">${esc(s.name)}</span> ${th(s.th_level)}${showClan && s.clan_name ? ` <span class="clan-pill">${esc(s.clan_name)}</span>` : ""}</td>
          <td class="r">${s.attacks_used}<span class="muted">/${s.attacks_available}</span>${s.missed ? ` <span class="bad-txt">−${s.missed}</span>` : ""}</td>
          <td class="r"><b>${n0(s.stars)}</b></td><td class="r">${n2(s.avg_stars)}</td><td class="r">${pct(s.avg_destruction, 1)}</td>
          <td class="r">${s.triples}</td><td class="r">${dur(s.avg_duration)}</td></tr>`).join("")}</tbody>
      </table></div>
      <div class="muted" style="font-size:12px;margin-top:10px">Ordenado pelo total de estrelas na liga do mês; desempate pela destruição média.</div>`
      : empty(`Sem guerras de liga registradas em ${mes}`, " A CWL acontece no começo de cada mês.")}
    </div>
    <div class="grid g2">
      <div class="card">
        <div class="card-h"><h3>Composição por CV</h3><span class="hint">médias do grupo</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>CV</th><th class="r">Jogadores</th><th class="r">Nível XP</th><th class="r">Heróis</th><th class="r">Troféus</th></tr></thead>
          <tbody>${dist.map((d) => `<tr><td>${th(d.th)}</td><td class="r">${d.count}</td><td class="r">${n0(d.avg_exp)}</td>
            <td class="r">${pct(d.heroes_pct)}</td><td class="r">${n0(d.avg_trophies)}</td></tr>`).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:10px">Heróis = soma dos níveis ÷ soma dos níveis máximos para o CV.</div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Últimas guerras</h3><a class="hint" href="#/guerras">ver todas →</a></div>
        ${warList(wars, showClan)}
      </div>
    </div>
  </div>`;

  view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  barChart(view.querySelector("#thchart"), dist.slice().reverse().map((d) => ({
    label: `CV${d.th}`, short: String(d.th), value: d.count,
    tip: `<b>CV${d.th}</b> · ${d.count} jogador(es)<br>XP médio ${n0(d.avg_exp)} · heróis ${pct(d.heroes_pct)}`,
  })));
}

function clanHero(clan, members, compact = false) {
  if (!clan) return `<div class="card">${empty("Clã ainda não coletado", "Rode o coletor uma vez para preencher os dados.")}</div>`;
  const badge = clan.badge_url ? `<img src="${esc(clan.badge_url)}" alt="">` : `<div class="badge-ph">${esc((clan.name || "?")[0])}</div>`;
  return `
  <div class="hero">
    ${badge}
    <div>
      <h1>${esc(clan.name)}</h1>
      <div class="meta"><span class="num">${esc(clan.tag)}</span><span>Nível ${n0(clan.clan_level)}</span>
        ${clan.war_league ? `<span>Liga de guerra: ${esc(clan.war_league)}</span>` : ""}<span>${n0(members ?? clan.members)}/50 membros</span></div>
    </div>
    <div class="record" ${compact ? 'style="display:none"' : ""}>
      <div class="big num">${n0(clan.war_wins)}<span class="muted" style="font-size:16px"> vitórias</span></div>
      <div class="muted" style="font-size:13px">${n0(clan.war_losses)} derrotas · ${n0(clan.war_ties)} empates · sequência ${n0(clan.war_win_streak)}</div>
    </div>
  </div>`;
}

const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

export function warList(wars, showClan = false) {
  if (!wars.length) return empty("Nenhuma guerra registrada ainda", "Elas aparecem aqui conforme o coletor roda.");
  const word = (w) => (w.state === "preparation" ? "Preparação" : w.state === "inWar" ? "Em batalha" : { win: "Vitória", lose: "Derrota", tie: "Empate" }[w.result] || "—");
  const cls = (w) => (["preparation", "inWar"].includes(w.state) ? "live" : w.result || "tie");
  return `<div class="list warlog">${wars.map((w) => `
    <a class="row warrow ${cls(w)}" href="#/guerra/${encodeURIComponent(w.id)}">
      <div class="grow">
        <div class="title">vs ${esc(w.opponent_name || "?")}</div>
        <div class="sub">${typeChip(w.war_type)} · ${date(w.start_time)} · ${w.team_size}×${w.team_size}${w.cwl_round ? ` · rodada ${w.cwl_round}` : ""}${showClan ? ` · <span class="clan-pill">${esc(w.clan_name)}</span>` : ""}</div>
      </div>
      <div class="wr-res">
        <b class="wr-word">${word(w)}</b>
        <div class="wr-score num"><i class="wr-star ${cls(w) === "win" ? "on" : ""}">★</i> ${n0(w.clan_stars)} <span class="muted">×</span> ${n0(w.opponent_stars)} <i class="wr-star ${cls(w) === "lose" ? "on" : ""}">★</i></div>
        <div class="wr-destr muted num">${pct(w.clan_destruction, 1)} × ${pct(w.opponent_destruction, 1)}</div>
      </div>
      <span class="wr-go" aria-hidden="true"></span>
    </a>`).join("")}</div>`;
}

// =====================================================================
// Guerras (ranking)
// =====================================================================
const warState = { types: [...ALL_TYPES], period: "30", sort: "avg_stars", dir: -1, onlyCurrent: true };

const COLS = [
  ["name", "Jogador", (s) => `<span class="pname">${esc(s.name)}</span> ${th(s.th_level)}`, "sticky-col"],
  ["wars", "Guerras", (s) => n0(s.wars), "r"],
  ["attacks_used", "Ataques", (s) => `${s.attacks_used}<span class="muted">/${s.attacks_available}</span>`, "r"],
  ["missed", "Perdidos", (s) => (s.missed ? `<span class="bad-txt">${s.missed}</span>` : "0"), "r"],
  ["pontos", "Pontos", (s) => s.pontos == null ? `<span class="muted">—</span>` : `<b class="pts">${n0(s.pontos)}</b>`, "r"],
  ["aprov", "Aproveit.", (s) => s.aprov == null ? "—" : `${Math.round(s.aprov)}%`, "r"],
  ["avg_stars", "★ média", (s) => `<b>${n2(s.avg_stars)}</b>`, "r"],
  ["avg_destruction", "Destr.", (s) => pct(s.avg_destruction, 1), "r"],
  ["avg_duration", "Tempo", (s) => dur(s.avg_duration), "r"],
  ["triple_rate", "Triplas", (s) => pct(s.triple_rate), "r"],
  ["avg_stars_same_th", "★ mesmo CV", (s) => n2(s.avg_stars_same_th), "r"],
  ["attacks_up", "↑ / = / ↓", (s) => `${s.attacks_up} / ${s.attacks_same} / ${s.attacks_down}`, "r"],
  ["up3", "3★ em CV ↑", (s) => s.up3 ? `<span class="good-txt"><b>${s.up3}</b></span>` : "0", "r"],
  ["down_fail", "Sem 3★ em CV ↓", (s) => s.down_fail ? `<span class="bad-txt"><b>${s.down_fail}</b></span>` : "0", "r"],
  ["avg_stars_conceded", "Defesa ★", (s) => n2(s.avg_stars_conceded), "r"],
];

export async function wars(view, { clanTag, clans }) {
  const draw = async () => {
    const { from, to } = periodRange(warState.period);
    view.innerHTML = filtersHtml() + spinner();
    bindFilters();
    if (!warState.types.length) { view.querySelector(".spinner").outerHTML = empty("Escolha ao menos um tipo de guerra"); return; }
    const polClan = clanTag || clans[0]?.tag;
    const [ws, stats, savedPol] = await Promise.all([api.wars({ from, to, types: warState.types, clan: clanTag }),
      api.warStats({ from, to, types: warState.types, clan: clanTag }), api.bonusPolicy?.(polClan).catch(() => null)]);
    const rows = stats.filter((s) => !warState.onlyCurrent || s.in_clan);
    const sum = warSummary(ws, stats);
    // índices por ataque + pontuação pela regra do clã (só Liga → regra da Liga; senão → regra das guerras normais)
    const jogadas = ws.filter((w) => ["inWar", "warEnded"].includes(w.state));
    const pre = jogadas.length ? await api.warAttacksMany(jogadas.map((w) => w.id)).catch(() => null) : null;
    const modoPol = warState.types.length === 1 && warState.types[0] === "cwl" ? "liga" : "normal";
    const pol = politicaPara(savedPol, modoPol);
    let dq = null;
    if (pre) {
      const sc = new Map(scoreSeason({ wars: jogadas, members: pre.members, attacks: pre.attacks, opps: pre.opps || [] }, pol).map((p) => [p.tag, p]));
      const up3 = {}, dn = {};
      for (const a of pre.attacks) {
        if (!a.attacker_th || !a.defender_th) continue;
        if (a.defender_th > a.attacker_th && a.stars === 3) up3[a.attacker_tag] = (up3[a.attacker_tag] || 0) + 1;
        if (a.defender_th < a.attacker_th && a.stars < 3) dn[a.attacker_tag] = (dn[a.attacker_tag] || 0) + 1;
      }
      for (const r of rows) {
        const p = sc.get(r.player_tag);
        r.pontos = p ? p.score : null; r.aprov = p?.aprov ?? null; r.up3 = up3[r.player_tag] || 0; r.down_fail = dn[r.player_tag] || 0;
      }
      dq = await destaquesAtaque(jogadas, rows, { showTime: true, onlyCurrent: warState.onlyCurrent }, pre);
    }
    const k = warState.sort, d = warState.dir;
    rows.sort((a, b) => {
      const x = a[k], y = b[k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * d;
    });
    const triples = stats.reduce((a, s) => a + s.triples, 0), zeros = stats.reduce((a, s) => a + s.zero_stars, 0);
    view.querySelector(".spinner").outerHTML = `
    <div class="stack">
      <div id="ligaAtual"></div>
      <div class="kpis">
        ${kpi("Guerras", n0(sum.wars), `${sum.wins}V · ${sum.losses}D · ${sum.ties}E`)}
        ${kpi("★ por ataque", n2(sum.avg_stars), `${n0(sum.attacks)} ataques`)}
        ${kpi("Ataques perdidos", n0(sum.missed), `${pct(sum.missed_rate)} dos disponíveis`)}
        ${kpi("Tempo médio", dur(sum.avg_duration), "por ataque")}
      </div>
      <div class="card">
        <div class="card-h"><h3>Resultado dos ataques</h3><span class="hint">${esc(PERIOD_LABEL[warState.period])}</span></div>
        ${stackBar([
          { value: zeros, color: STAR_COLORS[0], label: "0★" },
          { value: sum.attacks - triples - zeros, color: STAR_COLORS[1], label: "1–2★" },
          { value: triples, color: STAR_COLORS[2], label: "3★" },
        ])}
      </div>
      <div class="card">
        <div class="card-h"><h3>Ranking de guerra</h3><span class="hint">toque no título da coluna para ordenar</span></div>
        ${rows.length ? `<div class="table-wrap"><table>
          <thead><tr>${COLS.map(([key, label, , cls]) => `<th class="sortable ${cls || ""} ${k === key ? "sorted" : ""}" data-sort="${key}">${label}${k === key ? (d < 0 ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
          <tbody>${rows.map((s) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(s.player_tag)}">${COLS.map(([, , f, cls]) => `<td class="${cls || ""}">${f(s)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:10px">Pontos: regra ${modoPol === "liga" ? "da Liga" : "das guerras normais"} do clã (${esc(PRESETS_NOME(pol))}${pol.media ? ", pela média" : ""}) · <a class="hint" href="#/cwl-bonus">mudar as regras</a>. Aproveitamento = estrelas feitas ÷ possíveis.
          ↑ / = / ↓: ataques em CV maior, igual ou menor que o seu. 3★ em CV ↑: triplas em CV maior. Sem 3★ em CV ↓: ataques em CV menor sem tripla. Defesa ★: média de estrelas que o inimigo tirou de você.</div>`
        : empty("Nenhum ataque no período")}
      </div>
      ${dq ? destaquesHTML(dq) : ""}
      <div class="card"><div class="card-h"><h3>Guerras do período</h3></div>${warList(ws, !clanTag && clans.length > 1)}</div>
    </div>`;
    ligaAtual(view.querySelector("#ligaAtual"), clanTag || clans[0]?.tag, clans);
    view.querySelectorAll("th[data-sort]").forEach((el) => el.addEventListener("click", () => {
      const key = el.dataset.sort;
      warState.dir = warState.sort === key ? -warState.dir : key === "name" ? 1 : -1;
      warState.sort = key;
      draw();
    }));
    view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  };

  const filtersHtml = () => `
    <div class="topbar"><div><h1>Guerras</h1><div class="sub">Normal, amistosa e CWL — desempenho por jogador</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm primary" href="#/plano-guerra">⚔️ Plano de guerra</a><a class="btn sm" href="#/cwl">🏅 Liga de Clãs</a></div></div>
    <div class="filters">
      <div class="chips">${ALL_TYPES.map((t) => `<button class="chip ${warState.types.includes(t) ? "on" : ""}" data-type="${t}">${TYPE_LABEL[t]}</button>`).join("")}</div>
      <select class="select" id="period">${Object.entries(PERIOD_LABEL).map(([k, l]) => `<option value="${k}" ${k === warState.period ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label class="check"><input type="checkbox" id="cur" ${warState.onlyCurrent ? "checked" : ""}> Só membros atuais</label>
    </div>`;
  const bindFilters = () => {
    view.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => {
      const t = b.dataset.type;
      warState.types = warState.types.includes(t) ? warState.types.filter((x) => x !== t) : [...warState.types, t];
      draw();
    }));
    view.querySelector("#period").addEventListener("change", (e) => { warState.period = e.target.value; draw(); });
    view.querySelector("#cur").addEventListener("change", (e) => { warState.onlyCurrent = e.target.checked; draw(); });
  };
  await draw();
}

// Tabela da Liga em andamento (mês atual), no topo de Guerras e da Visão geral
export async function ligaAtual(host, tag, clans) {
  if (!host || !tag) return;
  const gs = await api.cwlGroups?.(tag).catch(() => []) || [];
  const mes = new Date().toISOString().slice(0, 7);
  const g = gs.find((x) => x.season === mes);
  if (g && host.isConnected) host.innerHTML = leagueTable(g, tag, clans.find((c) => c.tag === tag)?.war_league);
}

// =====================================================================
// Detalhe da guerra
// =====================================================================
/** Resumo da guerra: bases que faltam fechar, ataques que sobram, quem ainda não atacou e como estamos defendendo */
export function resumoGuerra(w, members, attacks) {
  if (w.state === "preparation") return "";
  const live = w.state === "inWar";
  const per = w.war_type === "cwl" ? 1 : (w.attacks_per_member || 2);
  const nossos = members.filter((m) => m.side === "clan").sort((a, b) => a.map_position - b.map_position);
  const ops = members.filter((m) => m.side === "opponent").sort((a, b) => a.map_position - b.map_position);
  const nossosAt = attacks.filter((a) => a.side === "clan"), delesAt = attacks.filter((a) => a.side !== "clan");
  const best = {}, bestDef = {};
  for (const a of nossosAt) best[a.defender_tag] = Math.max(best[a.defender_tag] ?? 0, a.stars || 0);
  for (const a of delesAt) bestDef[a.defender_tag] = Math.max(bestDef[a.defender_tag] ?? 0, a.stars || 0);
  const abertas = ops.filter((m) => (best[m.player_tag] ?? 0) < 3);
  const porCv = {}; for (const b of abertas) porCv[b.th_level] = (porCv[b.th_level] || 0) + 1;
  const usados = nossosAt.length, total = nossos.length * per, sobram = Math.max(0, total - usados);
  const triplas = nossosAt.filter((a) => a.stars === 3).length;
  const media = usados ? nossosAt.reduce((a, x) => a + (x.stars || 0), 0) / usados : null;
  const aprov = usados ? (nossosAt.reduce((a, x) => a + (x.stars || 0), 0) / (usados * 3)) * 100 : null;
  const potencial = abertas.reduce((a, m) => a + (3 - (best[m.player_tag] ?? 0)), 0);
  const cont = {}; for (const a of nossosAt) cont[a.attacker_tag] = (cont[a.attacker_tag] || 0) + 1;
  const faltaAtacar = nossos.filter((m) => (cont[m.player_tag] || 0) < per).map((m) => ({ ...m, resta: per - (cont[m.player_tag] || 0) }));
  const nossasAbertas = nossos.filter((m) => (bestDef[m.player_tag] ?? 0) < 3).length;
  const est = (n) => `<span class="fb-est">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span>`;
  const fimTxt = live ? `termina em ${fmtLeft(new Date(w.end_time) - Date.now())}` : "guerra encerrada";
  const kp = (l, v, f) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value num">${v}</div><div class="foot">${f}</div></div>`;
  return `<div class="stack">
    <div class="kpis">
      ${kp("Bases fechadas", `${ops.length - abertas.length}/${ops.length}`, `${abertas.length ? `faltam ${abertas.length} para 3★` : "todas com 3★"}`)}
      ${kp("Ataques usados", `${usados}/${total}`, `${sobram} sobrando · ${esc(fimTxt)}`)}
      ${kp("Aproveitamento", aprov == null ? "—" : `${Math.round(aprov)}%`, `${triplas} triplas · ${media == null ? "—" : n2(media)}★ por ataque`)}
      ${kp("Nossas bases que caíram", `${nossos.length - nossasAbertas}/${nossos.length}`, `levaram 3★ do adversário · ${delesAt.length} ataques deles`)}
      ${(() => { const f = ops.filter((m) => m.forca != null); if (!f.length) return ""; const med = f.reduce((a, m) => a + +m.forca, 0) / f.length; const fr = f.slice().sort((a, b) => a.forca - b.forca)[0];
        return kp("Força do adversário", `${Math.round(med)}%`, `média das ${f.length} bases · mais fraca: #${fr.map_position} CV${fr.th_level} (${Math.round(fr.forca)}%)`); })()}
    </div>
    ${abertas.length ? `<div class="faltam">
      <div class="fb-h"><div><b class="num">Faltam ${abertas.length} de ${ops.length}</b>
        <span>bases para fechar com 3★ · ${Object.entries(porCv).sort((a, b) => b[0] - a[0]).map(([cv, n]) => `${n}× CV${cv}`).join(" · ")}</span></div>
        <div class="fb-at"><b class="num">+${potencial}</b><span>estrelas ainda<br>possíveis</span></div></div>
      <div class="fb-list">${abertas.map((m) => { const e = best[m.player_tag] ?? 0; return `<span class="fb-base s${e}" title="${esc(m.name || "")}"><b class="num">#${m.map_position}</b><span>CV${m.th_level}</span>${est(e)}${m.forca != null ? `<small class="fb-forca num" title="Força da base: quanto heróis, laboratório, pets e equipamentos estão perto do máximo do CV">${Math.round(m.forca)}%</small>` : ""}</span>`; }).join("")}</div>
      <div class="fb-nota">#número = posição da base no mapa · estrelas = o melhor que já tiramos dela${ops.some((m) => m.forca != null) ? " · % = força da base (heróis, laboratório, pets e equipamentos)" : ""}${live ? ` · <a class="hint" href="#/plano-guerra/${encodeURIComponent(w.id)}">Planejar quem ataca</a>` : ""}</div>
    </div>` : ""}
    ${live && faltaAtacar.length ? `<div class="card"><div class="card-h"><h3>Ainda têm ataque</h3><span class="hint">${faltaAtacar.length} jogador(es) · ${sobram} ataque(s)</span></div>
      <div class="chips-lista">${faltaAtacar.map((m) => `<a class="pchip ${m.resta === per ? "zero" : ""}" href="#/jogador/${encodeURIComponent(m.player_tag)}">
        <span class="muted num">#${m.map_position}</span> ${esc(m.name)} ${th(m.th_level)} <b>${m.resta === per ? (per > 1 ? `${per} ataques` : "1 ataque") : "1 ataque"}</b></a>`).join("")}</div>
      <div class="muted" style="font-size:12px;margin-top:8px">Em vermelho: ainda não atacou nenhuma vez.</div></div>` : ""}
  </div>`;
}
const fmtLeft = (ms) => { if (ms <= 0) return "instantes"; const h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4); return h ? `${h}h ${m}min` : `${m}min`; };

export async function warDetail(view, { params: [id] }) {
  const { war: w, members, attacks } = await api.war(id);
  if (!w) { view.innerHTML = empty("Guerra não encontrada"); return; }
  const ours = members.filter((m) => m.side === "clan").sort((a, b) => a.map_position - b.map_position);
  const atkBy = new Map(), defBy = new Map();
  for (const a of attacks) {
    const map = a.side === "clan" ? atkBy : defBy, key = a.side === "clan" ? a.attacker_tag : a.defender_tag;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(a);
  }
  const apm = w.attacks_per_member;
  const atkCell = (a) => a
    ? `<div style="display:flex;gap:8px;align-items:center">${starsHtml(a.stars)}<span class="num">${pct(a.destruction)}</span>
        <span class="muted num" style="font-size:12px">→ #${a.defender_pos} ${th(a.defender_th)} · ${dur(a.duration)}</span></div>`
    : (w.state === "warEnded" ? `<span class="bad-txt">não atacou</span>` : `<span class="muted">—</span>`);

  let tab = "atk";
  const draw = () => {
    view.innerHTML = `
    <div class="stack">
      <div><a class="muted" href="#/guerras" style="font-size:13px">← Guerras</a></div>
      <div class="hero" style="flex-wrap:wrap">
        <div class="grow" style="flex:1;min-width:200px">
          <div class="sub" style="margin-bottom:6px">${typeChip(w.war_type)} <span class="muted" style="font-size:12.5px">· ${dateTime(w.start_time)} · ${w.team_size}×${w.team_size} · ${apm} ataque(s) cada${w.cwl_round ? ` · CWL rodada ${w.cwl_round}` : ""}</span></div>
          <h1>${esc(w.clan_name)} <span class="muted">vs</span> ${esc(w.opponent_name)}</h1>
          <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">${result(w)}
            ${["preparation", "inWar"].includes(w.state) ? `<a class="btn sm primary" href="#/plano-guerra/${encodeURIComponent(w.id)}">Plano de guerra</a>` : ""}
            <a class="btn sm" href="#/debrief/${encodeURIComponent(w.id)}">Resumo (debrief)</a></div>
        </div>
        <div class="record">
          <div class="big num">${n0(w.clan_stars)} <span class="muted">×</span> ${n0(w.opponent_stars)} <span style="color:var(--estrela)">★</span></div>
          <div class="muted num" style="font-size:13px">${pct(w.clan_destruction, 2)} × ${pct(w.opponent_destruction, 2)} · ataques ${n0(w.clan_attacks)} × ${n0(w.opponent_attacks)}</div>
        </div>
      </div>
      ${resumoGuerra(w, members, attacks)}
      <div class="seg"><button class="${tab === "atk" ? "on" : ""}" data-tab="atk">Nossos ataques</button><button class="${tab === "def" ? "on" : ""}" data-tab="def">Defesas</button></div>
      <div class="card"><div class="table-wrap"><table>
      ${tab === "atk" ? `
        <thead><tr><th>#</th><th class="sticky-col">Jogador</th>${Array.from({ length: apm }, (_, i) => `<th>Ataque ${i + 1}</th>`).join("")}</tr></thead>
        <tbody>${ours.map((m) => {
          const list = (atkBy.get(m.player_tag) || []).sort((a, b) => a.attack_order - b.attack_order);
          return `<tr class="click" data-href="#/jogador/${encodeURIComponent(m.player_tag)}"><td class="muted">${m.map_position}</td>
            <td class="sticky-col"><span class="pname">${esc(m.name)}</span> ${th(m.th_level)}</td>
            ${Array.from({ length: apm }, (_, i) => `<td>${atkCell(list[i])}</td>`).join("")}</tr>`;
        }).join("")}</tbody>` : `
        <thead><tr><th>#</th><th class="sticky-col">Jogador</th><th class="r">Vezes atacado</th><th>Pior ataque sofrido</th></tr></thead>
        <tbody>${ours.map((m) => {
          const list = defBy.get(m.player_tag) || [];
          const worst = list.slice().sort((a, b) => b.stars - a.stars || b.destruction - a.destruction)[0];
          return `<tr><td class="muted">${m.map_position}</td><td class="sticky-col"><span class="pname">${esc(m.name)}</span> ${th(m.th_level)}</td>
            <td class="r">${list.length}</td>
            <td>${worst ? `<div style="display:flex;gap:8px;align-items:center">${starsHtml(worst.stars)}<span class="num">${pct(worst.destruction)}</span><span class="muted" style="font-size:12px">por ${th(worst.attacker_th)} #${worst.attacker_pos}</span></div>` : `<span class="good-txt">intacto</span>`}</td></tr>`;
        }).join("")}</tbody>`}
      </table></div></div>
    </div>`;
    view.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; draw(); }));
    view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  };
  draw();
}

// =====================================================================
// Jogadores
// =====================================================================
const plState = { q: "", th: "all", sort: "th" };

export async function players(view, { clanTag, clans }) {
  const list = await api.players({ clan: clanTag });
  const showClan = !clanTag && clans.length > 1;
  const ths = [...new Set(list.map((p) => p.th_level))].sort((a, b) => b - a);
  const draw = () => {
    const q = plState.q.trim().toLowerCase();
    let rows = list.filter((p) => (plState.th === "all" || p.th_level === +plState.th) && (!q || p.name.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q)));
    const sorters = {
      th: (a, b) => b.th_level - a.th_level || b.exp_level - a.exp_level,
      heroes: (a, b) => (heroPct(b) ?? 0) - (heroPct(a) ?? 0),
      trophies: (a, b) => b.trophies - a.trophies,
      stars: (a, b) => b.war_stars - a.war_stars,
      donations: (a, b) => b.donations - a.donations,
    };
    rows = rows.sort(sorters[plState.sort]);
    view.querySelector("#plist").innerHTML = rows.length ? rows.map((p) => `
      <a class="pcard" href="#/jogador/${encodeURIComponent(p.tag)}">
        <div class="top">${thImg(p.th_level, 44)}<div class="grow" style="flex:1;min-width:0"><div class="pname" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</div>
          <div class="tag">${esc(ROLE_LABEL[p.role] || p.role || "")} · ${esc(p.tag)}${showClan && p.clan_name ? ` · ${esc(p.clan_name)}` : ""}</div></div>
          <div style="text-align:right"><div style="font:300 22px/1 var(--font-titulo);letter-spacing:-.02em" class="num">${pct(heroPct(p))}</div><div class="tag">heróis</div></div></div>
        <div class="heroes">${(p.heroes || []).map((h) => `<span class="hero-pill" title="${esc(nome(h.name))}: ${h.level}/${h.max}">${unitIcon(h.name, 22)}<b>${h.level}</b></span>`).join("")}</div>
        <div class="stats"><span>XP <b class="num">${n0(p.exp_level)}</b></span><span>🏆 <b class="num">${n0(p.trophies)}</b></span><span>★ guerra <b class="num">${n0(p.war_stars)}</b></span><span>Doações <b class="num">${n0(p.donations)}</b></span></div>
      </a>`).join("") : empty("Nenhum jogador encontrado");
    view.querySelector("#count").textContent = `${rows.length} de ${list.length}`;
  };
  view.innerHTML = `
    <div class="topbar"><div><h1>Jogadores</h1><div class="sub" id="count"></div></div></div>
    <div class="filters">
      <input class="input" id="q" placeholder="Buscar por nome ou tag" style="max-width:280px" value="${esc(plState.q)}">
      <select class="select" id="thf"><option value="all">Todos os CVs</option>${ths.map((t) => `<option value="${t}" ${String(t) === plState.th ? "selected" : ""}>CV${t}</option>`).join("")}</select>
      <select class="select" id="sort">
        ${[["th", "Ordenar: CV"], ["heroes", "Ordenar: heróis"], ["trophies", "Ordenar: troféus"], ["stars", "Ordenar: estrelas de guerra"], ["donations", "Ordenar: doações"]]
          .map(([k, l]) => `<option value="${k}" ${k === plState.sort ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div class="players" id="plist"></div>`;
  view.querySelector("#q").addEventListener("input", (e) => { plState.q = e.target.value; draw(); });
  view.querySelector("#thf").addEventListener("change", (e) => { plState.th = e.target.value; draw(); });
  view.querySelector("#sort").addEventListener("change", (e) => { plState.sort = e.target.value; draw(); });
  draw();
}

// =====================================================================
// Ficha do jogador
// =====================================================================
const SUPER_TROOPS = new Set(["Super Barbarian", "Super Archer", "Super Giant", "Sneaky Goblin", "Super Wall Breaker", "Rocket Balloon",
  "Super Wizard", "Super Dragon", "Inferno Dragon", "Super Minion", "Super Valkyrie", "Super Witch", "Ice Hound", "Super Bowler",
  "Super Miner", "Super Hog Rider", "Super Yeti"]);
const SIEGE = new Set(["Wall Wrecker", "Battle Blimp", "Stone Slammer", "Siege Barracks", "Log Launcher", "Flame Flinger", "Battle Drill", "Troop Launcher", "Sky Wagon"]);
const PETS = new Set(["L.A.S.S.I", "Electro Owl", "Mighty Yak", "Unicorn", "Frosty", "Diggy", "Poison Lizard", "Phoenix", "Spirit Fox",
  "Angry Jelly", "Sneezy", "Greedy Raven"]);
const ROLE_ORDER = ["leader", "coLeader", "admin", "member"];
const ROLE_TINT = { leader: "pessego", coLeader: "rosa", admin: "lilas", member: "ceu" };
const UP_CATS = [["all", "Tudo"], ["hero", "Heróis"], ["equipment", "Equipamentos"], ["troop", "Tropas"], ["spell", "Feitiços"], ["pet", "Pets"], ["siege", "Cerco"], ["cv", "CV"], ["bh", "Construtor"]];

function unitGrid(items, builder = false) {
  if (!items?.length) return `<div class="muted" style="font-size:13px">Nada desbloqueado ainda.</div>`;
  return `<div class="units">${items.map((u) => {
    const max = u.level >= u.max;
    return `<div class="unit ${max ? "max" : ""}" title="${esc(nome(u.name))}: ${u.level}/${u.max}">
      <div class="u-top">${unitIcon(u.name, 28, builder)}<span class="u-name">${esc(nome(u.name))}</span><span class="u-lvl">${u.level}<span class="muted">/${u.max}</span></span></div>
      <div class="bar"><i style="width:${u.max ? Math.min(100, (u.level / u.max) * 100) : 0}%"></i></div></div>`;
  }).join("")}</div>`;
}
const maxedLabel = (items) => items?.length ? `${items.filter((u) => u.level >= u.max).length} de ${items.length} no máximo` : "";
const sumPct = (items) => {
  const m = (items || []).reduce((a, u) => a + (u.max || 0), 0);
  return m ? ((items || []).reduce((a, u) => a + (u.level || 0), 0) / m) * 100 : null;
};
/** Linha de resumo no estilo "480 / 480 Heróis", com as unidades que faltam e quantos níveis faltam */
function catRow(iconName, label, items, builder = false) {
  if (!items?.length) return "";
  const lv = items.reduce((a, u) => a + (u.level || 0), 0), mx = items.reduce((a, u) => a + (u.max || 0), 0);
  const pend = items.filter((u) => u.level < u.max).sort((a, b) => (b.max - b.level) - (a.max - a.level));
  return `<div class="vcat">
    <div class="vcat-ico">${unitIcon(iconName, 46, builder)}</div>
    <div class="vcat-body">
      <div class="vcat-h"><b class="num">${n0(lv)}</b><span class="muted num"> / ${n0(mx)}</span><span class="vcat-l">${esc(label)}</span></div>
      <div class="bar"><i style="width:${mx ? Math.min(100, (lv / mx) * 100) : 0}%"></i></div>
      ${pend.length ? `<div class="pend">${pend.map((u) => `<span class="pend-u" title="${esc(nome(u.name))}: ${u.level}/${u.max}">${unitIcon(u.name, 38, builder)}<em>+${u.max - u.level}</em></span>`).join("")}</div>`
        : `<div class="maxed">Tudo no máximo</div>`}
    </div></div>`;
}
function fmtSpan(ms) {
  const d = Math.max(0, Math.round(ms / 864e5));
  const y = Math.floor(d / 365), m = Math.floor((d % 365) / 30), r = d % 365 % 30;
  const parts = [];
  if (y) parts.push(`${y} ano${y > 1 ? "s" : ""}`);
  if (m) parts.push(`${m} ${m > 1 ? "meses" : "mês"}`);
  if (r || !parts.length) parts.push(`${r} dia${r !== 1 ? "s" : ""}`);
  return parts.slice(0, 2).join(" e ");
}
const clashOfStatsUrl = (p) => `https://www.clashofstats.com/players/${encodeURIComponent(String(p.name || "").toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}.\-_]/gu, "") || "jogador")}-${p.tag.replace("#", "")}/history/`;

export async function playerDetail(view, { params: [tag], me }) {
  const [p, snaps, hist, bon, ups, stays, vex] = await Promise.all([
    api.player(tag), api.snapshots(tag), api.playerWarHistory(tag), api.bonuses({ player: tag }).catch(() => []),
    api.playerUpgrades(tag).catch(() => []), api.playerClanLog(tag).catch(() => []), api.village(tag).catch(() => null),
  ]);
  if (!p) { view.innerHTML = empty("Jogador não encontrado"); return; }
  const bonSent = bon.filter((b) => b.status === "enviado");
  const bonNext = bon.find((b) => b.status === "planejado");

  // ---- desempenho em guerra por tipo ----
  const group = (list, key) => list.reduce((m, x) => (m.get(x[key]) || m.set(x[key], []).get(x[key])).push(x) && m, new Map());
  const atkByWar = group(hist.attacks.filter((a) => a.wars), "war_id");
  const parts = (hist.parts || []).filter((x) => x.wars && ["inWar", "warEnded"].includes(x.wars.state))
    .sort((a, b) => new Date(b.wars.start_time) - new Date(a.wars.start_time));
  const avg = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null);
  const agg = (ps) => {
    const atks = ps.flatMap((x) => atkByWar.get(x.war_id) || []);
    const ended = ps.filter((x) => x.wars.state === "warEnded");
    return {
      wars: ps.length, attacks: atks.length,
      available: ps.reduce((a, x) => a + (x.wars.attacks_per_member || 0), 0),
      missed: ended.reduce((a, x) => a + Math.max((x.wars.attacks_per_member || 0) - x.attacks_used, 0), 0),
      stars: avg(atks.map((a) => a.stars)), destr: avg(atks.map((a) => +a.destruction)),
      time: avg(atks.map((a) => a.duration).filter(Boolean)),
      triples: atks.length ? (atks.filter((a) => a.stars === 3).length / atks.length) * 100 : null,
    };
  };
  const rowsByType = [...ALL_TYPES, "all"].map((t) => {
    const ps = t === "all" ? parts : parts.filter((x) => x.wars.war_type === t);
    return { t, last: agg(ps.slice(0, 10)), all: agg(ps) };
  });
  const trend = (a, b) => (a == null || b == null || Math.abs(a - b) < 0.1 ? "" : a > b
    ? ` <span class="good-txt" title="acima da média geral">↑</span>` : ` <span class="bad-txt" title="abaixo da média geral">↓</span>`);

  // ---- vila ----
  const troopsAll = (p.troops || []).filter((t) => !SUPER_TROOPS.has(t.name));
  const troops = troopsAll.filter((t) => !SIEGE.has(t.name) && !PETS.has(t.name));
  const siege = troopsAll.filter((t) => SIEGE.has(t.name));
  const pets = troopsAll.filter((t) => PETS.has(t.name));
  const lab = sumPct([...troops, ...siege, ...(p.spells || [])]);

  // ---- histórico no clã ----
  const now = Date.now();
  const roleTime = new Map();
  for (const s of stays) roleTime.set(s.role, (roleTime.get(s.role) || 0) + (new Date(s.last_seen) - new Date(s.first_seen)));
  const firstSeen = stays.length ? stays.map((s) => s.first_seen).sort()[0] : null;
  const totalTime = [...roleTime.values()].reduce((a, b) => a + b, 0);

  const metrics = { heroes_total: ["Níveis de heróis", (s) => s.heroes_total], war_stars: ["Estrelas de guerra", (s) => s.war_stars], trophies: ["Troféus", (s) => s.trophies] };
  let metric = "heroes_total", vmode = "resumo", upCat = "all";

  const progRow = (label, level, max, icon = "") => `
    <div class="prog-row"><span class="pr-label">${icon}${esc(label)}</span><div class="bar"><i style="width:${max ? Math.min(100, (level / max) * 100) : 0}%"></i></div>
      <span class="num" style="text-align:right">${level}<span class="muted">/${max}</span></span></div>`;

  const villageHtml = () => vmode === "resumo" ? `
      <div class="vgrid">
        <div>
          <div class="sec-h"><h4>Vila principal</h4><span class="muted" style="font-size:12.5px">CV${p.th_level}${p.th_weapon ? ` · arma nível ${p.th_weapon}` : ""}</span></div>
          ${catRow("Barbarian King", "Heróis", p.heroes)}
          ${catRow("Giant Gauntlet", "Equipamentos", p.equipment)}
          ${catRow("Barbarian", "Tropas", troops)}
          ${catRow("Lightning Spell", "Feitiços", p.spells)}
          ${catRow("Wall Wrecker", "Máquinas de cerco", siege)}
          ${catRow("L.A.S.S.I", "Pets", pets)}
        </div>
        <div>
          <div class="sec-h"><h4>Vila do construtor</h4><span class="muted" style="font-size:12.5px">CC${p.builder_hall ?? "—"} · 🏆 ${n0(p.builder_trophies)}</span></div>
          ${catRow("Battle Machine", "Heróis", p.builder_heroes, true)}
          ${catRow("Raged Barbarian", "Tropas", p.builder_troops, true)}
          ${!(p.builder_heroes || []).length && !(p.builder_troops || []).length ? `<div class="muted" style="font-size:13px">Sem dados da vila do construtor ainda.</div>` : ""}
        </div>
      </div>
      <div class="muted" style="font-size:12px;margin-top:12px">O número em cada ícone é quantos níveis faltam para o máximo do CV atual.</div>` : `
      <div class="sec-h"><h4>Heróis</h4><span class="muted" style="font-size:12.5px">${pct(heroPct(p))} do máximo</span></div>
      <div class="prog">${(p.heroes || []).map((h) => progRow(nome(h.name), h.level, h.max, unitIcon(h.name, 32))).join("") || `<div class="muted">Sem heróis.</div>`}</div>
      ${(p.equipment || []).length ? `<div class="sec-h"><h4>Equipamentos de herói</h4><span class="muted" style="font-size:12.5px">${maxedLabel(p.equipment)}</span></div>${unitGrid(p.equipment)}` : ""}
      <div class="sec-h"><h4>Tropas</h4><span class="muted" style="font-size:12.5px">${maxedLabel(troops)}</span></div>${unitGrid(troops)}
      <div class="sec-h"><h4>Feitiços</h4><span class="muted" style="font-size:12.5px">${maxedLabel(p.spells)}</span></div>${unitGrid(p.spells)}
      ${siege.length ? `<div class="sec-h"><h4>Máquinas de cerco</h4><span class="muted" style="font-size:12.5px">${maxedLabel(siege)}</span></div>${unitGrid(siege)}` : ""}
      ${pets.length ? `<div class="sec-h"><h4>Pets</h4><span class="muted" style="font-size:12.5px">${maxedLabel(pets)}</span></div>${unitGrid(pets)}` : ""}
      <div class="sec-h"><h4>Vila do construtor · heróis</h4></div>
      <div class="prog">${(p.builder_heroes || []).map((h) => progRow(nome(h.name), h.level, h.max, unitIcon(h.name, 32, true))).join("") || `<div class="muted">Sem dados ainda.</div>`}</div>
      <div class="sec-h"><h4>Vila do construtor · tropas</h4><span class="muted" style="font-size:12.5px">${maxedLabel(p.builder_troops)}</span></div>${unitGrid(p.builder_troops, true)}
      <div class="muted" style="font-size:12px;margin-top:12px">Verde = nível máximo para o CV atual. Supertropas ficam de fora (usam o nível da tropa normal).</div>`;

  const upsHtml = () => {
    const list = ups.filter((u) => upCat === "all" || (upCat === "bh" ? u.category.startsWith("bh") : u.category === upCat));
    if (!list.length) return empty(ups.length ? "Nenhuma evolução nesta categoria" : "Nenhuma evolução registrada ainda",
      ups.length ? "" : " As evoluções aparecem a partir do 2º dia de coleta, comparando os níveis de um dia para o outro.");
    const byMonth = new Map();
    for (const u of list) {
      const k = u.detected_at.slice(0, 7);
      if (!byMonth.has(k)) byMonth.set(k, []);
      byMonth.get(k).push(u);
    }
    return [...byMonth.entries()].map(([k, us]) => `
      <div class="sec-h"><h4>${esc(new Date(k + "-15").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))}</h4><span class="muted" style="font-size:12.5px">${us.length} evoluç${us.length > 1 ? "ões" : "ão"}</span></div>
      <div class="uplog">${us.map((u) => `<span class="up-u" title="${esc(nome(u.name))}: ${u.from_level} → ${u.to_level} · ${esc(date(u.detected_at, { day: "2-digit", month: "short" }))}">
        ${u.category === "cv" ? thImg(u.to_level, 42) : unitIcon(u.name, 42, u.category.startsWith("bh"))}<em>${u.to_level}</em></span>`).join("")}</div>`).join("");
  };

  view.innerHTML = `
  <div class="stack">
    <div><a class="muted" href="#/jogadores" style="font-size:13px">← Jogadores</a></div>
    <div class="hero">
      ${thImg(p.th_level, 76)}
      <div style="min-width:0"><h1>${esc(p.name)}</h1>
        <div class="meta"><span class="num">${esc(p.tag)}</span>${p.clan_name ? `<span class="clan-pill">${esc(p.clan_name)}</span>` : ""}
          <span>${esc(ROLE_LABEL[p.role] || p.role || "")}</span>
          ${p.league_name ? `<span>${esc(p.league_name)}</span>` : ""}${p.in_clan ? "" : `<span class="bad-txt">fora dos clãs</span>`}
          <span>${p.war_preference === "out" ? "Fora de guerra" : "Disponível p/ guerra"}</span>
          ${me?.admin ? `<a href="#/bonus" class="clan-pill" style="background:var(--sol-t);color:var(--sol-i)">Bônus da liga: ${bonSent.length
            ? `${bonSent.length}× · último ${seasonLabel(bonSent.map((b) => b.season).sort().pop())}` : "nunca recebeu"}${bonNext ? ` · na fila (${seasonLabel(bonNext.season)})` : ""}</a>` : ""}</div></div>
    </div>
    <section class="perfil-jogo">
      <div class="pj-liga">
        <div class="pj-xp" title="Nível de experiência"><b class="num">${n0(p.exp_level)}</b></div>
        ${p.league_icon ? `<img class="pj-liga-ico" src="${esc(p.league_icon)}" alt="">` : `<img class="pj-liga-ico" src="img/vila/trofeu.webp" alt="">`}
        <div class="pj-liga-t"><small>Liga ranqueada</small><b>${esc(p.league_name || "Sem liga")}</b>
          <span class="pj-trof"><img src="img/vila/trofeu.webp" alt=""> <b class="num">${n0(p.trophies)}</b> troféus</span></div>
      </div>
      <div class="pj-grid">
        ${[["trofeu", "Recorde de troféus", p.best_trophies], ["estrela", "Estrelas de guerra", p.war_stars],
          ["espadas", "Ataques vencidos", p.attack_wins], ["escudo", "Defesas vencidas", p.defense_wins],
          ["gema", "Tropas doadas", p.donations], ["engrenagem", "Tropas recebidas", p.donations_received],
          ["mapa", "Ouro na capital", p.capital_contributions], ["trofeu", `Troféus no construtor${p.builder_hall ? ` (CC${p.builder_hall})` : ""}`, p.builder_trophies]]
          .filter(([, , v]) => v != null).map(([ico, l, v]) => `<div class="pj-st"><img src="img/vila/${ico}.webp" alt=""><div><b class="num">${n0(v)}</b><small>${esc(l)}</small></div></div>`).join("")}
      </div>
      <div class="muted pj-nota">Do perfil no jogo. Ataques, defesas e doações contam a temporada atual.</div>
    </section>
    <div class="kpis">
      ${kpi("Heróis", pct(heroPct(p)), `do máximo para CV${p.th_level}`)}
      ${kpi("Laboratório", pct(lab), "tropas, feitiços e cerco")}
      ${kpi("★ guerra · últimas 10", n2(rowsByType[3].last.stars), `${rowsByType[3].last.attacks} ataques · ${pct(rowsByType[3].last.triples)} triplas`)}
      ${kpi("No clã há", firstSeen ? fmtSpan(now - new Date(firstSeen)) : "—", firstSeen ? `desde ${date(firstSeen, { day: "2-digit", month: "short", year: "numeric" })}` : "")}
    </div>
    <a class="card vlink" href="#/analise/${encodeURIComponent(tag)}"><div><b>Análise completa da conta</b><div class="muted" style="font-size:13px">Prontidão para guerra, rush, prioridade de melhorias, tempo para maximizar e equipamentos</div></div><span>→</span></a>
    ${vex ? `<a class="card vlink" href="#/vila/${encodeURIComponent(tag)}"><div><b>Vila detalhada</b><div class="muted" style="font-size:13px">Construções, muros e o que está evoluindo · dados de ${date(vex.exported_at, { day: "2-digit", month: "short" })}</div></div><span>→</span></a>` : ""}
    <div class="card">
      <div class="card-h"><h3>Vila</h3><div class="seg" id="vseg"><button data-v="resumo" class="on">Resumo</button><button data-v="niveis">Todos os níveis</button></div></div>
      <div id="village">${villageHtml()}</div>
    </div>
    <div class="card">
      <div class="card-h"><h3>Desempenho em guerra</h3><span class="hint">desde o início da coleta</span></div>
      ${parts.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Tipo</th><th class="r">Guerras</th><th class="r">★ últimas 10</th><th class="r">★ geral</th><th class="r">Destr.</th><th class="r">Tempo</th><th class="r">Triplas</th><th class="r">Perdidos</th></tr></thead>
        <tbody>${rowsByType.map(({ t, last, all }) => `<tr${t === "all" ? ' style="font-weight:650"' : ""}>
          <td>${t === "all" ? "Todas" : typeChip(t)}</td><td class="r">${all.wars}</td>
          <td class="r"><b>${n2(last.stars)}</b>${trend(last.stars, all.stars)}</td><td class="r">${n2(all.stars)}</td>
          <td class="r">${pct(all.destr, 1)}</td><td class="r">${dur(all.time)}</td><td class="r">${pct(all.triples)}</td>
          <td class="r">${all.missed ? `<span class="bad-txt">${all.missed}</span>` : "0"}<span class="muted">/${all.available}</span></td></tr>`).join("")}</tbody>
      </table></div>
      <div class="muted" style="font-size:12px;margin-top:10px">"Últimas 10" considera as 10 guerras mais recentes daquele tipo. A seta compara com a média geral do jogador.</div>`
      : empty("Ainda sem guerras registradas", "Os números aparecem conforme o coletor guarda as guerras.")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Evoluções</h3><span class="hint">${ups.length ? `${ups.length} registradas` : "a partir da coleta"}</span></div>
      <div class="chips" id="upcats" style="margin-bottom:6px">${UP_CATS.map(([k, l]) => `<button class="chip ${k === upCat ? "on" : ""}" data-c="${k}">${l}</button>`).join("")}</div>
      <div id="uplog">${upsHtml()}</div>
    </div>
    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Histórico no clã</h3><a class="hint" href="${clashOfStatsUrl(p)}" target="_blank" rel="noopener">histórico global ↗</a></div>
        ${stays.length ? `
          <div class="roles">${ROLE_ORDER.filter((r) => roleTime.has(r)).map((r) => `
            <div class="role-b"><div class="role-n">${esc(ROLE_LABEL[r] || r)}</div><div class="muted" style="font-size:12.5px">${fmtSpan(roleTime.get(r))}</div>
              <div class="bar"><i style="width:${totalTime ? (roleTime.get(r) / totalTime) * 100 : 0}%;background:var(--${ROLE_TINT[r] || "grafite"}-f)"></i></div></div>`).join("")}</div>
          <div class="list" style="margin-top:12px">${stays.map((s) => {
            const open = now - new Date(s.last_seen) < 2 * 864e5;
            return `<div class="row"><div class="grow"><div class="title">${esc(s.clan_name || s.clan_tag)} · ${esc(ROLE_LABEL[s.role] || s.role || "—")}</div>
              <div class="sub">${date(s.first_seen, { day: "2-digit", month: "short", year: "numeric" })} → ${open ? "hoje" : date(s.last_seen, { day: "2-digit", month: "short", year: "numeric" })} · ${fmtSpan(new Date(s.last_seen) - new Date(s.first_seen))}</div></div>
              ${open ? `<span class="type normal">atual</span>` : ""}</div>`;
          }).join("")}</div>
          <div class="muted" style="font-size:12px;margin-top:10px">Considera só os clãs acompanhados pelo app, a partir do início da coleta. O link "histórico global" abre o Clash of Stats.</div>`
          : empty("Sem histórico ainda", " O período no clã começa a contar a partir da primeira coleta.")}
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-h"><h3>Evolução</h3><div class="seg" id="mseg">${Object.entries(metrics).map(([k, [l]]) => `<button data-m="${k}" class="${k === metric ? "on" : ""}">${l}</button>`).join("")}</div></div>
          <div id="evo"></div>
          <div class="muted" style="font-size:12px;margin-top:8px">Uma foto por dia, a partir do primeiro dia de coleta.</div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Últimas guerras</h3><span class="hint">${parts.length} no total</span></div>
          ${parts.length ? `<div class="list">${parts.slice(0, 10).map((x) => {
            const as = (atkByWar.get(x.war_id) || []).sort((a, b) => a.attack_order - b.attack_order);
            const missedN = x.wars.state === "warEnded" ? Math.max((x.wars.attacks_per_member || 0) - x.attacks_used, 0) : 0;
            return `<a class="row" href="#/guerra/${encodeURIComponent(x.war_id)}">
              <div class="grow"><div class="title">vs ${esc(x.wars.opponent_name)}</div>
                <div class="sub">${typeChip(x.wars.war_type)} · ${date(x.wars.start_time)} · <span class="clan-pill">${esc(x.wars.clan_name)}</span></div></div>
              <div style="text-align:right;display:grid;gap:2px">${as.map((a) => `<div>${starsHtml(a.stars)} <span class="num muted" style="font-size:12px">${pct(a.destruction)}</span></div>`).join("")}
                ${missedN ? `<div class="bad-txt" style="font-size:12px">${missedN} não usado(s)</div>` : ""}${!as.length && !missedN ? `<div class="muted" style="font-size:12px">aguardando</div>` : ""}</div>
            </a>`;
          }).join("")}</div>` : empty("Sem guerras ainda")}
        </div>
      </div>
    </div>
  </div>`;

  const drawEvo = () => {
    const host = view.querySelector("#evo");
    host.innerHTML = "";
    const [label, get] = metrics[metric];
    const pts = snaps.map((s) => ({ x: s.snap_date + "T12:00:00", y: get(s) })).filter((x) => x.y != null);
    if (pts.length < 2) { host.innerHTML = empty("Ainda sem histórico suficiente", "A linha aparece depois de 2 dias de coleta."); return; }
    lineChart(host, pts.map((x) => ({ ...x, tip: `<b>${new Date(x.x).toLocaleDateString("pt-BR")}</b><br>${label}: ${n0(x.y)}` })), { fmt: (v) => n0(v) });
  };
  view.querySelectorAll("#mseg button").forEach((b) => b.addEventListener("click", () => {
    metric = b.dataset.m;
    view.querySelectorAll("#mseg button").forEach((x) => x.classList.toggle("on", x === b));
    drawEvo();
  }));
  view.querySelectorAll("#vseg button").forEach((b) => b.addEventListener("click", () => {
    vmode = b.dataset.v;
    view.querySelectorAll("#vseg button").forEach((x) => x.classList.toggle("on", x === b));
    view.querySelector("#village").innerHTML = villageHtml();
  }));
  view.querySelectorAll("#upcats .chip").forEach((b) => b.addEventListener("click", () => {
    upCat = b.dataset.c;
    view.querySelectorAll("#upcats .chip").forEach((x) => x.classList.toggle("on", x === b));
    view.querySelector("#uplog").innerHTML = upsHtml();
  }));
  drawEvo();
}

// =====================================================================
// Relatórios
// =====================================================================
const reportLink = (slug) => `${location.origin}${location.pathname}${location.search}#/r/${slug}`;
const slugify = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");

export async function reports(view, { clan, clans, clanTag }) {
  const draw = async () => {
    const list = await api.reports();
    view.innerHTML = `
    <div class="topbar"><div><h1>Relatórios</h1><div class="sub">Gere uma página pública com os números de um período e mande o link no grupo. Clã: <b class="ink2">${esc(clan ? clan.name : clans.length > 1 ? "ambos" : clans[0]?.name || "—")}</b> (troque no seletor acima).</div></div></div>
    <div class="grid g2" style="align-items:start">
      <form class="card stack" id="rf">
        <h3>Novo relatório</h3>
        <div class="field"><label for="rt">Título</label><input class="input" id="rt" required placeholder="Ex.: CWL de outubro" value=""></div>
        <div class="field"><label>Tipos de guerra</label>
          <div class="chips" id="rtypes">${ALL_TYPES.map((t) => `<button type="button" class="chip on" data-type="${t}">${TYPE_LABEL[t]}</button>`).join("")}</div></div>
        <div class="field"><label for="rp">Período</label>
          <select class="select" id="rp">${Object.entries(PERIOD_LABEL).map(([k, l]) => `<option value="${k}" ${k === "30" ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <label class="check"><input type="checkbox" id="rtime" checked> Mostrar tempo de ataque</label>
        <label class="check"><input type="checkbox" id="rcur" checked> Só membros atuais no ranking</label>
        <label class="check"><input type="checkbox" id="rcomp" checked> Incluir composição do clã por CV</label>
        <label class="check"><input type="checkbox" id="rdest" checked> Destaques de ataque: mais rápidos, triplas em CV acima e falhas em CV abaixo</label>
        <button class="btn primary" type="submit">Gerar link público</button>
        <div class="muted" style="font-size:12.5px">O relatório guarda os números de agora. O link continua mostrando os mesmos dados mesmo depois que o clã mudar.</div>
      </form>
      <div class="card">
        <div class="card-h"><h3>Publicados</h3><span class="hint">${list.length}</span></div>
        ${list.length ? `<div class="list">${list.map((r) => `
          <div class="row">
            <div class="grow"><div class="title">${esc(r.title)}</div>
              <div class="sub">${dateTime(r.created_at)}${r.created_by_email ? ` · ${esc(r.created_by_email)}` : ""}${r.revoked ? ` · <span class="bad-txt">link desativado</span>` : ""}</div></div>
            ${r.revoked ? "" : `
              <button class="btn sm" data-copy="${esc(r.slug)}">Copiar link</button>
              <a class="btn sm ghost" href="#/r/${esc(r.slug)}" target="_blank" rel="noopener">Abrir</a>
              <button class="btn sm ghost danger" data-revoke="${esc(r.id)}">Desativar</button>`}
          </div>`).join("")}</div>` : empty("Nenhum relatório ainda")}
      </div>
    </div>`;

    view.querySelectorAll("#rtypes .chip").forEach((b) => b.addEventListener("click", () => b.classList.toggle("on")));
    view.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copy(reportLink(b.dataset.copy))));
    view.querySelectorAll("[data-revoke]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Desativar este link? Quem tiver o link não vai mais conseguir abrir.")) return;
      await api.revokeReport(b.dataset.revoke);
      toast("Link desativado");
      draw();
    }));
    view.querySelector("#rf").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      const types = [...view.querySelectorAll("#rtypes .chip.on")].map((b) => b.dataset.type);
      if (!types.length) { toast("Escolha ao menos um tipo"); return; }
      btn.disabled = true; btn.textContent = "Gerando…";
      try {
        const opts = {
          period: view.querySelector("#rp").value, types,
          showTime: view.querySelector("#rtime").checked, onlyCurrent: view.querySelector("#rcur").checked,
          composition: view.querySelector("#rcomp").checked, destaques: view.querySelector("#rdest").checked,
        };
        opts.clanTag = clanTag;
        const data = await buildReportData(clan || (clans.length < 2 ? clans[0] : null), opts, clans);
        const rep = await api.createReport({
          slug: slugify(), title: view.querySelector("#rt").value.trim(),
          subtitle: `${clan ? clan.name : clans.length > 1 ? "Todos os clãs" : clans[0]?.name || ""} · ${PERIOD_LABEL[opts.period]} · ${types.map((t) => TYPE_LABEL[t]).join(", ")}`, params: opts, data,
        });
        await copy(reportLink(rep.slug), "Relatório criado — link copiado!");
        draw();
      } catch (err) {
        btn.disabled = false; btn.textContent = "Gerar link público";
        toast("Erro: " + err.message);
      }
    });
  };
  view.innerHTML = spinner();
  await draw();
}

async function copy(text, msg = "Link copiado!") {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { prompt("Copie o link:", text); }
}

async function buildReportData(clan, opts, clans = []) {
  const { from, to } = periodRange(opts.period);
  const [ws, stats, pls] = await Promise.all([
    api.wars({ from, to, types: opts.types, clan: opts.clanTag }), api.warStats({ from, to, types: opts.types, clan: opts.clanTag }),
    opts.composition ? api.players({ clan: opts.clanTag }) : [],
  ]);
  if (!clan && clans.length > 1) clan = { name: clans.map((c) => c.name).join(" + "), tag: clans.map((c) => c.tag).join(" · ") };
  const rows = stats.filter((s) => !opts.onlyCurrent || s.in_clan).map((s) => {
    const o = { ...s };
    if (!opts.showTime) delete o.avg_duration;
    return o;
  });
  return {
    generated_at: new Date().toISOString(),
    from: from.toISOString(), to: to.toISOString(),
    clan: clan ? { name: clan.name, tag: clan.tag, badge_url: clan.badge_url, clan_level: clan.clan_level, war_league: clan.war_league } : null,
    summary: warSummary(ws, stats),
    ranking: rows,
    wars: ws.map((w) => ({ war_type: w.war_type, start_time: w.start_time, opponent_name: w.opponent_name, clan_stars: w.clan_stars,
      opponent_stars: w.opponent_stars, clan_destruction: w.clan_destruction, opponent_destruction: w.opponent_destruction,
      result: w.result, state: w.state, team_size: w.team_size, cwl_round: w.cwl_round })),
    composition: opts.composition ? thDistribution(pls) : null,
    destaques: opts.destaques ? await destaquesAtaque(ws, rows, opts) : null,
  };
}

/** Destaques por ataque: os mais rápidos (triplas), triplas em CV acima e ataques em CV abaixo sem tripla */
async function destaquesAtaque(ws, rows, opts, pre = null) {
  const ids = ws.filter((w) => w.state !== "preparation").map((w) => w.id);
  if (!ids.length) return { rapidos: [], acima: [], abaixo: [] };
  const { members, attacks } = pre || await api.warAttacksMany(ids);
  const warOf = Object.fromEntries(ws.map((w) => [w.id, w]));
  const nomeOf = {};
  for (const m of members) nomeOf[m.player_tag] = m.name;
  for (const r of rows) nomeOf[r.player_tag] ||= r.name;
  const atuais = new Set(rows.map((r) => r.player_tag));
  const ok = (a) => a.attacker_th && a.defender_th && (!opts.onlyCurrent || atuais.has(a.attacker_tag));
  const item = (a) => ({ tag: a.attacker_tag, nome: nomeOf[a.attacker_tag] || a.attacker_tag, de: a.attacker_th, em: a.defender_th,
    estrelas: a.stars, destr: a.destruction, tempo: a.duration, vs: warOf[a.war_id]?.opponent_name || "", data: warOf[a.war_id]?.start_time });
  const porJogador = (lst) => {
    const g = new Map();
    for (const a of lst) {
      const k = a.attacker_tag;
      if (!g.has(k)) g.set(k, { tag: k, nome: nomeOf[k] || k, ataques: [] });
      g.get(k).ataques.push(item(a));
    }
    return [...g.values()].sort((x, y) => y.ataques.length - x.ataques.length || x.nome.localeCompare(y.nome));
  };
  const rapidos = opts.showTime ? attacks.filter((a) => ok(a) && a.stars === 3 && a.duration > 0)
    .sort((x, y) => x.duration - y.duration).slice(0, 10).map(item) : [];
  const acima = porJogador(attacks.filter((a) => ok(a) && a.defender_th > a.attacker_th && a.stars === 3));
  const abaixo = porJogador(attacks.filter((a) => ok(a) && a.defender_th < a.attacker_th && a.stars < 3));
  return { rapidos, acima, abaixo };
}

// =====================================================================
// Relatório público (sem login)
// =====================================================================
export async function publicReport(root, slug) {
  let rep;
  try { rep = await api.publicReport(slug); } catch { rep = null; }
  if (!rep) {
    root.innerHTML = `<div class="login"><div class="card" style="max-width:380px">${empty("Relatório indisponível", "O link pode ter sido desativado.")}</div></div>`;
    return;
  }
  const d = rep.data, s = d.summary || {};
  const showTime = d.ranking?.some((r) => "avg_duration" in r);
  const cols = COLS.filter(([k]) => showTime || k !== "avg_duration");
  document.title = rep.title;
  root.innerHTML = `
  <div class="report">
    <div class="report-head">
      ${d.clan?.badge_url ? `<img src="${esc(d.clan.badge_url)}" alt="" width="56" height="56">` : `<div class="badge-ph" style="width:56px;height:56px">${esc((d.clan?.name || "?")[0])}</div>`}
      <div><div class="muted" style="font-size:13px">${esc(d.clan?.name || "")} · ${esc(d.clan?.tag || "")}</div>
        <h1>${esc(rep.title)}</h1><div class="muted" style="font-size:13px">${esc(rep.subtitle || "")} · ${date(d.from, { day: "2-digit", month: "short", year: "numeric" })} a ${date(d.generated_at, { day: "2-digit", month: "short", year: "numeric" })}</div></div>
    </div>
    <div class="kpis">
      ${kpi("Guerras", n0(s.wars), `${s.wins}V · ${s.losses}D · ${s.ties}E`)}
      ${kpi("★ por ataque", n2(s.avg_stars), `${n0(s.attacks)} ataques`)}
      ${kpi("Triplas", pct(s.triple_rate), "dos ataques")}
      ${kpi("Ataques perdidos", n0(s.missed), `${pct(s.missed_rate)} dos disponíveis`)}
    </div>
    <div class="card">
      <div class="card-h"><h3>Ranking</h3></div>
      ${d.ranking?.length ? `<div class="table-wrap"><table>
        <thead><tr><th class="r">#</th>${cols.map(([, label, , cls]) => `<th class="${cls || ""}">${label}</th>`).join("")}</tr></thead>
        <tbody>${d.ranking.map((r, i) => `<tr><td class="r muted">${i + 1}</td>${cols.map(([, , f, cls]) => `<td class="${cls || ""}">${f(r)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>` : empty("Sem ataques no período")}
    </div>
    ${d.destaques ? destaquesHTML(d.destaques) : ""}
    <div class="grid ${d.composition ? "g2" : ""}">
      ${d.composition ? `<div class="card"><div class="card-h"><h3>Jogadores por CV</h3></div><div id="pthc"></div></div>` : ""}
      <div class="card"><div class="card-h"><h3>Guerras</h3><span class="hint">${(d.wars || []).length}</span></div>
        <div class="list">${(d.wars || []).map((w) => `<div class="row"><div class="grow"><div class="title">vs ${esc(w.opponent_name)}</div>
          <div class="sub">${typeChip(w.war_type)} · ${date(w.start_time)}${w.cwl_round ? ` · rodada ${w.cwl_round}` : ""}</div></div>
          <div style="text-align:right"><div class="score num">${n0(w.clan_stars)}<span class="muted" style="font-size:14px"> × ${n0(w.opponent_stars)}</span></div>${result(w)}</div></div>`).join("") || empty("Nenhuma guerra")}</div>
      </div>
    </div>
    <div class="report-foot">Gerado em ${dateTime(d.generated_at)} · os números não mudam depois de publicados</div>
  </div>`;
  if (d.composition) {
    barChart(root.querySelector("#pthc"), d.composition.slice().reverse().map((c) => ({ label: `CV${c.th}`, short: String(c.th), value: c.count })));
  }
}

function destaquesHTML(d) {
  const estrelas = (n) => `<span class="est">${"★".repeat(n || 0)}<i>${"★".repeat(3 - (n || 0))}</i></span>`;
  const cv = (a) => `<span class="cvx">CV${a.de} <i>→</i> CV${a.em}</span>`;
  const grupo = (lst, cls, vazio) => lst.length ? `<div class="list">${lst.map((p) => `
    <details class="dq-p ${cls}"><summary><div class="grow"><div class="title">${esc(p.nome)}</div>
      <div class="sub">${Object.entries(p.ataques.reduce((o, a) => { const k = `CV${a.de}→${a.em}`; o[k] = (o[k] || 0) + 1; return o; }, {}))
        .map(([k, n]) => `${n > 1 ? `${n}× ` : ""}${k}`).join(" · ")} · toque para ver</div></div><b class="dq-n num">${p.ataques.length}</b></summary>
      <div class="dq-at">${p.ataques.map((a) => `<div>${cv(a)} ${estrelas(a.estrelas)} <span class="muted">${pct(a.destr, 0)} · vs ${esc(a.vs)} · ${date(a.data)}</span></div>`).join("")}</div>
    </details>`).join("")}</div>` : empty(vazio);
  return `
    ${d.rapidos?.length ? `<div class="card">
      <div class="card-h"><h3>⚡ Triplas mais rápidas</h3><span class="hint">menor tempo para fechar 3 estrelas</span></div>
      <div class="table-wrap"><table><thead><tr><th class="r">#</th><th>Jogador</th><th>Ataque</th><th class="r">Tempo</th><th>Guerra</th></tr></thead>
      <tbody>${d.rapidos.map((a, i) => `<tr><td class="r">${i < 3 ? `<span class="medal m${i + 1}">${i + 1}</span>` : `<span class="muted">${i + 1}</span>`}</td>
        <td><span class="pname">${esc(a.nome)}</span></td><td>${cv(a)}</td><td class="r"><b>${dur(a.tempo)}</b></td>
        <td class="muted">vs ${esc(a.vs)} · ${date(a.data)}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
    <div class="grid g2" style="align-items:start">
      <div class="card"><div class="card-h"><h3>🔥 Triplas em CV acima</h3><span class="hint">atacou CV maior que o seu e fez 3 estrelas</span></div>
        ${grupo(d.acima || [], "bom", "Ninguém fez tripla em CV acima no período")}</div>
      <div class="card"><div class="card-h"><h3>⚠️ Sem tripla em CV abaixo</h3><span class="hint">atacou CV menor que o seu e não fez 3 estrelas</span></div>
        ${grupo(d.abaixo || [], "ruim", "Todos os ataques em CV abaixo foram triplas")}</div>
    </div>`;
}

// =====================================================================
// Gestão de usuários (admins)
// =====================================================================
const genPass = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
const siteUrl = () => location.origin + location.pathname;

/** Caixa com o link + código, para copiar ou mandar no WhatsApp */
function linkBox({ code, nome }) {
  const link = linkOf(code);
  const msg = `QG do Clã${nome ? ` — acesso de ${nome}` : ""}\nToque para entrar: ${link}\nOu digite o código no app: ${fmtCode(code)}`;
  return `<div class="card stack" style="background:var(--menta-t);color:var(--menta-i);padding:14px;border-radius:16px;box-shadow:none">
    <b>Link de acesso${nome ? ` · ${esc(nome)}` : ""}</b>
    <div class="num" style="font-size:22px;letter-spacing:.06em">${esc(fmtCode(code))}</div>
    <div style="font-size:12.5px;word-break:break-all">${esc(link)}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn sm" type="button" data-copytxt="${esc(msg)}">Copiar mensagem</button>
      <a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Mandar no WhatsApp</a>
    </div>
    <div style="font-size:12px">Quem tiver o link entra como essa pessoa. Se vazar, gere um novo.</div>
  </div>`;
}
function bindLinkBox(root) {
  root.querySelectorAll("[data-copytxt]").forEach((b) => b.addEventListener("click", () => copy(b.dataset.copytxt, "Mensagem copiada")));
}

const isGuest = (a) => /^m-/.test(a.email || "") && !a.player_tag && !a.is_admin && (a.nome || "Visitante") === "Visitante";

export async function access(view, { me }) {
  if (!me.admin) { view.innerHTML = empty("Só admins podem gerenciar o acesso"); return; }
  let created = null;
  const draw = async () => {
    const [list, players, lk, aj] = await Promise.all([api.access(), api.players({ all: false }), api.links().catch(() => []), api.ajustesQG().catch(() => ({ exigir_token: true, acesso_livre: true }))]);
    const links = new Map(); for (const l of lk) if (!links.has(l.email)) links.set(l.email, l.code);
    const pName = new Map(players.map((p) => [p.tag, p.name]));
    const pRole = new Map(players.map((p) => [p.tag, p.role]));
    const admins = list.filter((a) => a.is_admin).length;
    view.innerHTML = `
    <div class="topbar"><div><h1>Gestão</h1><div class="sub">Quem entra no app e o que cada um pode fazer</div></div></div>
    <div class="stack">
      <div class="kpis">
        ${kpi("Usuários", n0(list.length), "com acesso ao app")}
        ${kpi("Admins", n0(admins), "veem e editam tudo")}
        ${kpi("Membros", n0(list.length - admins), "veem rankings e o básico")}
        ${kpi("Com jogador vinculado", n0(list.filter((a) => a.player_tag).length), "e-mail ligado a uma vila")}
      </div>
      <div class="card stack" id="ident">
        <div class="card-h" style="margin:0"><h3>Identificação</h3><span class="hint">vale para todos na hora</span></div>
        <label class="toggle-row"><input type="checkbox" id="ajLivre" ${aj.acesso_livre !== false ? "checked" : ""}>
          <span><b>Acesso livre</b><small class="muted">Quem abre o app entra direto e vê o clã. Informar a vila (tag) fica opcional. Desligado, só entra quem vincular a vila.</small></span></label>
        <label class="toggle-row"><input type="checkbox" id="ajToken" ${aj.exigir_token !== false ? "checked" : ""}>
          <span><b>Exigir token do jogo ao vincular a vila</b><small class="muted">Ligado, a pessoa prova que a vila é dela com o token de API do jogo. Desligado, basta digitar a tag ou escolher na lista (qualquer um pode se passar por outro).</small></span></label>
        <label class="toggle-row"><input type="checkbox" id="ajLider" ${aj.lideres_admin !== false ? "checked" : ""}>
          <span><b>Líder e colíderes são admins</b><small class="muted">Quem vincular a vila e for líder ou colíder no jogo ganha o acesso de admin do QG, desde que tenha confirmado a vila com o token do jogo. Se perder o cargo no jogo, perde o admin na próxima coleta.</small></span></label>
      </div>
      <div class="grid g2" style="align-items:start">
        <form class="card stack" id="nf">
          <div class="card-h" style="margin:0"><h3>Novo acesso por link</h3></div>
          <div class="muted" style="font-size:13px">A pessoa não cria conta nem usa e-mail: você manda o link e ela entra. No celular, abre direto no app. Sem vila escolhida, ela mesma diz quem é na primeira entrada.</div>
          <div class="field"><label for="nj">Para quem? <span class="muted" style="font-weight:400">(opcional)</span></label>
            <select class="select" id="nj"><option value="">Link livre: a pessoa escolhe a vila dela ao entrar</option>${players.filter((p) => !list.some((a) => a.player_tag === p.tag)).map((p) => `<option value="${esc(p.tag)}">${esc(p.name)} · CV${p.th_level}${p.clan_name ? ` · ${esc(p.clan_name)}` : ""}</option>`).join("")}</select></div>
          <div class="field"><label>Perfil</label>
            <div class="seg" id="nr"><button type="button" data-v="membro" class="on">Membro</button><button type="button" data-v="admin">Admin</button></div></div>
          <button class="btn primary" type="submit">Criar link</button>
          ${created ? linkBox(created) : ""}
        </form>
        <div class="card">
          <div class="card-h"><h3>O que cada perfil pode fazer</h3></div>
          <div class="list">
            <div class="row"><span class="type cwl">Admin</span><div class="grow"><div class="sub" style="color:var(--tinta-2)">Vê tudo e edita tudo: visão geral, guerras, jogadores, bônus da liga, relatórios e esta gestão de usuários.</div></div></div>
            <div class="row"><span class="type normal">Membro</span><div class="grow"><div class="sub" style="color:var(--tinta-2)">Só visualiza: visão geral (Top 5, liga do mês, composição), ranking de guerras e perfil dos jogadores. Não vê bônus, relatórios nem esta tela.</div></div></div>
          </div>
          <div class="muted" style="font-size:12px;margin-top:10px">Cada pessoa vê o próprio código em "Minha conta" (toque no seu nome no topo) para entrar em outro aparelho.</div>
        </div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Usuários</h3><span class="hint">${list.length}</span></div>
        ${list.some(isGuest) ? `<div class="muted" style="font-size:12.5px;margin-bottom:6px">👀 ${list.filter(isGuest).length} visitante(s) sem vila escolhida (entraram pelo link do site). Somem sozinhos após 30 dias parados.</div>` : ""}
        <div class="list">${list.filter((a) => !isGuest(a)).map((a) => {
          const isMe = a.email === me.email;
          return `<div class="row act">
            <div class="avatar" style="flex:none">${esc(((a.nome || a.username || a.email)[0] || "?").toUpperCase())}</div>
            <div class="grow"><div class="title">${esc(a.username || a.email)}${a.nome ? ` <span class="muted" style="font-weight:400">· ${esc(a.nome)}</span>` : ""}</div>
              <div class="sub"><span class="type ${a.is_admin ? "cwl" : "normal"}">${a.is_admin ? "Admin" : "Membro"}</span>
                ${a.player_tag ? `<span>${esc(pName.get(a.player_tag) || a.player_tag)} · ${esc(a.player_tag)}</span>${pRole.get(a.player_tag) ? `<span class="type ${pRole.get(a.player_tag) === "leader" || pRole.get(a.player_tag) === "coLeader" ? "cwl" : "normal"}">${esc(ROLE_LABEL[pRole.get(a.player_tag)] || pRole.get(a.player_tag))}</span>` : ""}`
                  : `<span class="${a.is_admin ? "bad-txt" : "muted"}">sem vila ligada</span>`}
                <span>${links.has(a.email) ? `entra por link${a.username ? " ou senha" : ""}` : a.username ? "usuário e senha" : "entra por e-mail"}</span></div></div>
            ${isMe ? `<span class="muted" style="font-size:12px">você</span>` : `
              <button class="btn sm ghost" data-admin="${esc(a.email)}" data-v="${a.is_admin ? 0 : 1}">${a.is_admin ? "Tornar membro" : "Tornar admin"}</button>
              ${links.has(a.email) ? `<button class="btn sm ghost" data-copylink="${esc(links.get(a.email))}" data-nome="${esc(a.nome || a.username || "")}">Link</button>` : ""}
              <button class="btn sm ghost" data-newlink="${esc(a.email)}" data-nome="${esc(a.nome || a.username || "")}">${links.has(a.email) ? "Novo link" : "Gerar link"}</button>
              <button class="btn sm ghost danger" data-del="${esc(a.email)}">Remover</button>`}
          </div>`;
        }).join("")}</div>
      </div>
    </div>`;
    const salvarAj = async (patch, el) => {
      el.disabled = true;
      try { await api.salvarAjustesQG(patch); toast("Ajuste salvo"); }
      catch (e) { el.checked = !el.checked; toast("Não salvou: " + e.message); }
      el.disabled = false;
    };
    view.querySelector("#ajLivre").addEventListener("change", (e) => salvarAj({ acesso_livre: e.target.checked }, e.target));
    view.querySelector("#ajToken").addEventListener("change", (e) => salvarAj({ exigir_token: e.target.checked }, e.target));
    view.querySelector("#ajLider").addEventListener("change", (e) => salvarAj({ lideres_admin: e.target.checked }, e.target));

    let role = "membro";
    view.querySelectorAll("#nr button").forEach((b) => b.addEventListener("click", () => {
      role = b.dataset.v; view.querySelectorAll("#nr button").forEach((x) => x.classList.toggle("on", x === b));
    }));
    bindLinkBox(view);
    view.querySelector("#nf").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      const sel = view.querySelector("#nj");
      const nome = sel.value ? sel.selectedOptions[0].textContent.split(" · ")[0] : "";
      if (role === "admin" && !sel.value) { toast("Para criar um admin, escolha a vila dele"); return; }
      btn.disabled = true;
      try {
        const code = await api.adminCreateLink({ nome, isAdmin: role === "admin", playerTag: sel.value });
        created = { code, nome };
        toast("Link criado"); draw();
      } catch (err) { btn.disabled = false; toast(err.message.replace(/^.*?: /, "")); }
    });
    view.querySelectorAll("[data-copylink]").forEach((b) => b.addEventListener("click", () => { created = { code: b.dataset.copylink, nome: b.dataset.nome }; draw(); }));
    view.querySelectorAll("[data-newlink]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.confirm !== "1" && b.textContent.includes("Novo")) { b.dataset.confirm = "1"; b.textContent = "O antigo para de funcionar. Confirmar?"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Novo link"; }, 4000); return; }
      try { const code = await api.adminNewLink(b.dataset.newlink); created = { code, nome: b.dataset.nome }; toast("Link novo criado"); draw(); scrollTo(0, 0); }
      catch (err) { toast(err.message); }
    }));
    view.querySelectorAll("[data-admin]").forEach((b) => b.addEventListener("click", async () => {
      await api.setAdmin(b.dataset.admin, b.dataset.v === "1"); toast("Perfil alterado"); created = null; draw();
    }));
    view.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Confirmar"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Remover"; }, 3500); return; }
      try { await api.adminDeleteUser(b.dataset.del); toast("Usuário removido"); created = null; draw(); }
      catch (err) { toast(err.message); }
    }));
  };
  view.innerHTML = spinner();
  await draw();
}

// =====================================================================
// Minha conta (todos)
// =====================================================================
export async function account(view, { me }) {
  view.innerHTML = `
  <div class="topbar"><div><h1>Minha conta</h1><div class="sub">${esc(me.nome || (me.email?.endsWith("@qg-do-cla.app") ? me.email.split("@")[0] : me.email) || "")} · ${me.admin ? "Admin" : "Membro"}</div></div></div>
  <div class="grid g2" style="align-items:start">
    <div class="card stack">
      <h3>${/^m-/.test(me.email || "") ? "Entrar como admin ou com meu código" : "Trocar de conta"}</h3>
      <div class="muted" style="font-size:13px">Admins entram com usuário e senha. Quem recebeu um código pessoal também entra por aqui.</div>
      <a class="btn sm" href="#/login" style="justify-self:start">Abrir tela de entrada</a>
    </div>
    <div class="card stack" id="cc">
      <h3>Entrar em outro aparelho</h3>
      <div class="muted" style="font-size:13px">No celular ou tablet, abra o app e digite este código (ou mande o link para você mesmo).</div>
      <div id="ccv">${spinner()}</div>
      <button class="btn ghost sm" type="button" id="ccnew" style="justify-self:start">Gerar código novo</button>
      <div class="muted" style="font-size:12px">O código é só seu: quem tiver ele entra na sua conta. Gerar um novo desativa o anterior.</div>
    </div>
    <form class="card stack" id="pf" ${/^m-/.test(me.email || "") ? "hidden" : ""}>
      <h3>Trocar senha</h3>
      <div class="field"><label for="p1">Nova senha</label><input class="input" id="p1" type="password" minlength="6" required autocomplete="new-password"></div>
      <div class="field"><label for="p2">Repita a nova senha</label><input class="input" id="p2" type="password" minlength="6" required autocomplete="new-password"></div>
      <button class="btn primary" type="submit">Salvar senha</button>
      ${me.email && !me.email.endsWith("@qg-do-cla.app") ? `<div class="muted" style="font-size:12.5px">Depois de definir a senha, você pode entrar com o seu e-mail e essa senha, sem esperar código.</div>` : ""}
    </form>
    <div class="card stack">
      <h3>Minha vila</h3>
      ${me.tag ? `<div>Ligada à vila <b class="num">${esc(me.tag)}</b>. <a class="hint" href="#/vila">Abrir Minha vila →</a></div>` :
        `<div class="muted" style="font-size:13px">Informe a sua vila para ver os seus heróis, construções e o seu desempenho em destaque.</div>`}
      <a class="btn primary" href="#/identificar" style="justify-self:start">${me.tag ? "Trocar de vila" : "Colocar a tag da minha vila"}</a>
    </div>
    <div class="card stack">
      <h3>Sair da conta</h3>
      <div class="muted" style="font-size:13px">Encerra a sessão neste aparelho e esquece o código guardado. Depois você entra de novo e escolhe a sua vila.</div>
      <button class="btn danger" data-act="logout" style="justify-self:start">Sair da conta</button>
    </div>
  </div>`;
  const showCode = async (novo = false) => {
    const box = view.querySelector("#ccv");
    try {
      const c = await api.myAccessCode(novo);
      box.innerHTML = `<div class="num" style="font-size:24px;letter-spacing:.06em">${esc(fmtCode(c))}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn sm" type="button" data-copytxt="${esc(fmtCode(c))}">Copiar código</button>
          <button class="btn sm" type="button" data-copytxt="${esc(linkOf(c))}">Copiar link</button></div>`;
      bindLinkBox(box);
    } catch (err) { box.innerHTML = `<div class="muted" style="font-size:13px">${esc(err.message)}</div>`; }
  };
  showCode();
  const nb = view.querySelector("#ccnew");
  nb.addEventListener("click", () => {
    if (nb.dataset.confirm !== "1") { nb.dataset.confirm = "1"; nb.textContent = "O código atual para de funcionar. Confirmar?"; setTimeout(() => { nb.dataset.confirm = ""; nb.textContent = "Gerar código novo"; }, 4000); return; }
    nb.dataset.confirm = ""; nb.textContent = "Gerar código novo"; showCode(true);
  });
  view.querySelector("#pf").addEventListener("submit", async (e) => {
    e.preventDefault();
    const a = view.querySelector("#p1").value, b = view.querySelector("#p2").value;
    if (a !== b) { toast("As senhas não são iguais"); return; }
    try { await api.changeMyPassword(a); toast("Senha salva"); e.target.reset(); }
    catch (err) { toast("Erro: " + err.message); }
  });
}

// =====================================================================
// Bônus da liga (CWL)
// =====================================================================
const seasonLabel = (s) => {
  if (!s) return "—";
  const [y, m] = s.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "").replace(" de ", "/");
};
const seasonShift = (s, n) => { const [y, m] = s.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const thisSeason = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

const bonusState = { season: null };

export async function bonus(view, { clanTag, clans }) {
  const showClan = !clanTag && clans.length > 1;
  if (!bonusState.season) bonusState.season = seasonShift(thisSeason(), -1); // padrão: a liga que passou

  const draw = async (prefill = null) => {
    const season = bonusState.season;
    const [y, m] = season.split("-").map(Number);
    const from = new Date(y, m - 1, 1), to = new Date(y, m, 1);
    const [list, players, cwl] = await Promise.all([
      api.bonuses({ clan: clanTag }), api.players({ clan: clanTag }),
      api.warStats({ from, to, types: ["cwl"], clan: clanTag }),
    ]);
    const sent = list.filter((b) => b.status === "enviado");
    const planned = list.filter((b) => b.status === "planejado").sort((a, b) => a.season.localeCompare(b.season));
    const inSeason = sent.filter((b) => b.season === season);
    const lastByPlayer = new Map();
    for (const b of sent) if (!lastByPlayer.has(b.player_tag) || b.season > lastByPlayer.get(b.player_tag)) lastByPlayer.set(b.player_tag, b.season);

    // Sugestão: ranking da liga da temporada (estrelas), marcando quem ganhou nas 2 temporadas anteriores
    const recent = new Set(sent.filter((b) => b.season >= seasonShift(season, -2) && b.season < season).map((b) => b.player_tag));
    const already = new Set(inSeason.map((b) => b.player_tag));
    const sugg = cwl.filter((s) => s.attacks_used > 0)
      .sort((a, b) => b.stars - a.stars || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0))
      .map((s) => ({ ...s, recent: recent.has(s.player_tag), got: already.has(s.player_tag) }));

    // Resumo por jogador
    const byPlayer = new Map();
    for (const b of sent) {
      const r = byPlayer.get(b.player_tag) || { tag: b.player_tag, name: b.player_name, times: 0, medals: 0, last: "" };
      r.times++; r.medals += b.medals || 0; if (b.season > r.last) { r.last = b.season; r.name = b.player_name; }
      byPlayer.set(b.player_tag, r);
    }
    const summary = [...byPlayer.values()].sort((a, b) => b.times - a.times || b.medals - a.medals);
    const seasons = [...new Set(sent.map((b) => b.season))].sort().reverse();

    const seasonOpts = Array.from({ length: 13 }, (_, i) => seasonShift(thisSeason(), 1 - i));
    const pf = prefill || {};

    view.innerHTML = `
    <div class="topbar">
      <div><h1>Bônus da liga</h1><div class="sub">Quem recebeu as medalhas de bônus da CWL, quanto, e quem está na fila</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a class="btn sm primary" href="#/cwl-bonus">🏅 Calculadora de bônus</a>
      <select class="select" id="bseason" aria-label="Temporada">${seasonOpts.map((s) => `<option value="${s}" ${s === season ? "selected" : ""}>Liga de ${seasonLabel(s)}</option>`).join("")}</select></div>
    </div>
    <div class="stack">
      <div class="kpis">
        ${kpi(`Bônus em ${seasonLabel(season)}`, n0(inSeason.length), "jogadores premiados")}
        ${kpi("Medalhas na temporada", n0(inSeason.reduce((a, b) => a + (b.medals || 0), 0)), "somadas")}
        ${kpi("Já ganharam", n0(byPlayer.size), "jogadores no histórico")}
        ${kpi("Na fila", n0(planned.length), "bônus planejados")}
      </div>
      <div class="grid g2" style="align-items:start">
        <form class="card stack" id="bf">
          <div class="card-h" style="margin:0"><h3>Lançar bônus</h3></div>
          <div class="grid g2" style="gap:12px">
            <div class="field"><label for="bs">Temporada</label>
              <select class="select" id="bs">${seasonOpts.map((s) => `<option value="${s}" ${s === (pf.season || season) ? "selected" : ""}>${seasonLabel(s)}</option>`).join("")}</select></div>
            <div class="field"><label for="bm">Medalhas</label><input class="input num" id="bm" type="number" min="0" step="1" required value="${esc(pf.medals ?? "")}" placeholder="Ex.: 60"></div>
          </div>
          <div class="field"><label for="bp">Jogador</label>
            <select class="select" id="bp" required><option value="">Escolha…</option>
              ${players.map((p) => `<option value="${esc(p.tag)}" ${p.tag === pf.tag ? "selected" : ""}>${esc(p.name)} · CV${p.th_level}${showClan ? ` · ${esc(p.clan_name || "")}` : ""}</option>`).join("")}
            </select></div>
          <div class="field"><label>Situação</label>
            <div class="seg" id="bst"><button type="button" data-v="enviado" class="${pf.status !== "planejado" ? "on" : ""}">Já enviado</button><button type="button" data-v="planejado" class="${pf.status === "planejado" ? "on" : ""}">Próximo (planejado)</button></div></div>
          <div class="field"><label for="bn">Observação</label><input class="input" id="bn" placeholder="Opcional" value="${esc(pf.note || "")}"></div>
          <button class="btn primary" type="submit">Lançar</button>
        </form>
        <div class="card">
          <div class="card-h"><h3>Sugestão · liga de ${seasonLabel(season)}</h3><span class="hint">mais estrelas primeiro</span></div>
          ${sugg.length ? `<div class="table-wrap"><table>
            <thead><tr><th class="r">#</th><th>Jogador</th><th class="r">Estrelas</th><th class="r">Ataques</th><th>Último bônus</th><th></th></tr></thead>
            <tbody>${sugg.map((s, i) => `<tr>
              <td class="r muted">${i + 1}</td>
              <td><span class="pname">${esc(s.name)}</span> ${th(s.th_level)}</td>
              <td class="r"><b>${n0(s.stars)}</b></td>
              <td class="r">${s.attacks_used}<span class="muted">/${s.attacks_available}</span></td>
              <td>${s.got ? `<span class="good-txt">nesta liga</span>` : lastByPlayer.has(s.player_tag)
                ? `<span class="${s.recent ? "bad-txt" : "muted"}">${seasonLabel(lastByPlayer.get(s.player_tag))}</span>` : `<span class="muted">nunca</span>`}</td>
              <td class="r">${s.got ? "" : `<button class="btn sm" type="button" data-pick="${esc(s.player_tag)}">Lançar</button>`}</td></tr>`).join("")}</tbody>
          </table></div>
          <div class="muted" style="font-size:12px;margin-top:10px">Em vermelho: ganhou bônus em uma das 2 ligas anteriores. A decisão final é dos líderes.</div>`
          : empty(`Sem guerras de liga registradas em ${seasonLabel(season)}`, " A sugestão usa os ataques da CWL coletados no mês.")}
        </div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Próximos</h3><span class="hint">${planned.length} na fila</span></div>
        ${planned.length ? `<div class="list">${planned.map((b) => `
          <div class="row act">
            <div class="grow"><div class="title">${esc(b.player_name)}</div>
              <div class="sub">Liga de ${seasonLabel(b.season)} · ${n0(b.medals)} medalhas${b.note ? ` · ${esc(b.note)}` : ""}</div></div>
            <button class="btn sm" data-send="${esc(b.id)}">Marcar como enviado</button>
            <button class="btn sm ghost danger" data-del="${esc(b.id)}">Remover</button>
          </div>`).join("")}</div>` : empty("Ninguém na fila", " Lance como \"Próximo (planejado)\" para montar a fila da próxima liga.")}
      </div>
      <div class="grid g2" style="align-items:start">
        <div class="card">
          <div class="card-h"><h3>Histórico</h3><span class="hint">${sent.length} bônus enviados</span></div>
          ${seasons.length ? seasons.map((s) => {
            const rows = sent.filter((b) => b.season === s);
            return `<div class="sec-h"><h4>Liga de ${seasonLabel(s)}</h4><span class="muted" style="font-size:12.5px">${rows.length} jogadores · ${n0(rows.reduce((a, b) => a + (b.medals || 0), 0))} medalhas</span></div>
              <div class="list">${rows.map((b) => `<div class="row">
                <div class="grow"><div class="title">${esc(b.player_name)}</div>
                  <div class="sub">${n0(b.medals)} medalhas · lançado por ${esc((b.created_by_email || "").split("@")[0] || "—")} em ${date(b.created_at)}${b.note ? ` · ${esc(b.note)}` : ""}</div></div>
                <button class="btn sm ghost danger" data-del="${esc(b.id)}" aria-label="Apagar">Apagar</button></div>`).join("")}</div>`;
          }).join("") : empty("Nenhum bônus lançado ainda")}
        </div>
        <div class="card">
          <div class="card-h"><h3>Quem já ganhou</h3><span class="hint">histórico completo</span></div>
          ${summary.length ? `<div class="table-wrap"><table>
            <thead><tr><th>Jogador</th><th class="r">Vezes</th><th class="r">Medalhas</th><th>Último</th></tr></thead>
            <tbody>${summary.map((r) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(r.tag)}"><td class="pname">${esc(r.name)}</td>
              <td class="r">${r.times}</td><td class="r">${n0(r.medals)}</td><td>${seasonLabel(r.last)}</td></tr>`).join("")}</tbody>
          </table></div>` : empty("Ninguém ainda")}
        </div>
      </div>
    </div>`;

    let status = pf.status === "planejado" ? "planejado" : "enviado";
    view.querySelector("#bseason").addEventListener("change", (e) => { bonusState.season = e.target.value; draw(); });
    view.querySelectorAll("#bst button").forEach((b) => b.addEventListener("click", () => {
      status = b.dataset.v;
      view.querySelectorAll("#bst button").forEach((x) => x.classList.toggle("on", x === b));
    }));
    view.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
      draw({ tag: b.dataset.pick, season, status: "enviado" }).then(() => {
        view.querySelector("#bm")?.focus();
        view.querySelector("#bf")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }));
    view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
    view.querySelectorAll("[data-send]").forEach((b) => b.addEventListener("click", async () => {
      await api.updateBonus(b.dataset.send, { status: "enviado" }); toast("Marcado como enviado"); draw();
    }));
    view.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Confirmar"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Apagar"; }, 3000); return; }
      await api.deleteBonus(b.dataset.del); toast("Apagado"); draw();
    }));
    view.querySelector("#bf").addEventListener("submit", async (e) => {
      e.preventDefault();
      const tag = view.querySelector("#bp").value;
      const p = players.find((x) => x.tag === tag);
      const s = view.querySelector("#bs").value;
      if (!p) { toast("Escolha o jogador"); return; }
      if (status === "enviado" && sent.some((b) => b.player_tag === tag && b.season === s)) {
        toast(`${p.name} já tem bônus lançado nessa liga`); return;
      }
      const btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await api.addBonus({ season: s, clan_tag: p.clan_tag || clanTag, player_tag: tag, player_name: p.name,
          medals: Math.max(0, parseInt(view.querySelector("#bm").value, 10) || 0), status, note: view.querySelector("#bn").value.trim() || null });
        toast(status === "planejado" ? "Adicionado à fila" : "Bônus lançado");
        draw();
      } catch (err) { btn.disabled = false; toast("Erro: " + err.message); }
    });
  };
  view.innerHTML = spinner();
  await draw();
}


// =====================================================================
// Minha vila / vila de um jogador
// =====================================================================
export async function myVillage(view, { me }) {
  if (!me.tag) {
    view.innerHTML = `<div class="topbar"><div><h1>Minha vila</h1><div class="sub">Construções, muros e o que está evoluindo</div></div></div>
      <div class="card stack" style="max-width:560px">
        <h3>Ligue sua conta à sua vila</h3>
        <div class="muted" style="font-size:13.5px">Vá em <b>Minha conta</b>, informe a tag e o token de API do jogo. Leva um minuto.</div>
        <a class="btn primary" href="#/conta" style="justify-self:start">Ir para Minha conta</a>
      </div>`;
    return;
  }
  return villagePage(view, me.tag, true);
}

export async function villageOf(view, { params: [tag], me }) {
  return villagePage(view, tag, me.tag === tag);
}

async function villagePage(view, tag, editable) {
  const [exp, p] = await Promise.all([api.village(tag).catch(() => null), api.player(tag).catch(() => null)]);
  const draw = (row) => renderVillage(view, row, {
    editable, tag, player: p ? { name: p.name, tag: p.tag } : { tag },
    onSave: async (data) => { await api.saveVillage(tag, data); draw(await api.village(tag)); },
  });
  if (!exp && !editable) {
    view.innerHTML = `<div class="topbar"><div><h1>${esc(p?.name || tag)}</h1><div class="sub">Vila detalhada</div></div></div>` +
      `<div class="card">${empty("Sem dados da vila", " Só o próprio jogador pode enviar, em Minha vila.")}</div>`;
    return;
  }
  await draw(exp);
}

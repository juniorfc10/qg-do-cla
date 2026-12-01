// Visão geral no estilo "painel do jogo": banner com a arte da vila, guerras em cartões VS,
// medalhões de indicadores, atalhos ilustrados, coluna lateral (Minha vila, Próximos eventos, Taverna)
// e faixa de números do clã no rodapé.
import { api } from "./api.js";
import { esc, n0, n1, n2, pct, dur, date, th, toast, empty, nome, unitIcon, thImg, ROLE_LABEL } from "./ui.js";
import { barChart } from "./charts.js";
import { warSummary, thDistribution, periodRange } from "./stats.js";
import { ligaAtual } from "./views.js";
import { raidWindow, gamesWindow, cwlWindow, left } from "./eventos.js";

const ALL_TYPES = ["normal", "friendly", "cwl"];
const IMG = (n) => `img/vila/${n}.webp`;

const badgeImg = (url, name, cls = "") => url
  ? `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy">`
  : `<span class="${cls} badge-ph">${esc((name || "?")[0])}</span>`;

// ---------------------------------------------------------------------------
// Banner principal
// ---------------------------------------------------------------------------
function banner(clan, clans, membersOf, current) {
  const list = clan ? [clan] : clans;
  if (!list.length) return `<section class="dash-hero"><div class="dh-body"><h1 class="dh-title">QG do Clã</h1>
    <p class="dh-sub">O clã ainda não foi coletado. Os dados aparecem aqui depois da primeira coleta.</p></div></section>`;
  const main = list[0];
  const many = list.length > 1;
  const live = current && ["preparation", "inWar"].includes(current.state);
  const liveTxt = current?.state === "inWar" ? `Guerra em andamento · termina em ${left(new Date(current.end_time) - Date.now())}`
    : current?.state === "preparation" ? `Dia de preparação · começa em ${left(new Date(current.start_time) - Date.now())}` : "";
  return `
  <section class="dash-hero">
    <div class="dh-art" aria-hidden="true"></div>
    <div class="dh-body">
      <div class="dh-badges">${list.map((c) => badgeImg(c.badge_url, c.name, "dh-badge")).join("")}</div>
      <div class="dh-text">
        ${live ? `<a class="dh-live" href="#/guerra/${encodeURIComponent(current.id)}"><i></i>${esc(liveTxt)}</a>` : ""}
        <h1 class="dh-title">${many ? list.map((c) => esc(c.name)).join(" <span>&amp;</span> ") : esc(main.name)}</h1>
        <div class="dh-chips">
          ${many ? `<span>${list.length} clãs</span><span>${n0(list.reduce((a, c) => a + (membersOf(c) ?? 0), 0))} membros</span>`
            : `<span class="num">${esc(main.tag)}</span><span>Nível ${n0(main.clan_level)}</span>
               ${main.war_league ? `<span>${esc(main.war_league)}</span>` : ""}<span>${n0(membersOf(main))}/50 membros</span>`}
        </div>
        <div class="dh-cta">
          ${live ? `<a class="btn primary" href="#/plano-guerra/${encodeURIComponent(current.id)}">Planejar ataques</a>` : `<a class="btn primary" href="#/guerras">Ver guerras</a>`}
          <a class="btn" href="#/jogadores">Jogadores</a>
        </div>
      </div>
      ${many ? "" : `<div class="dh-record">
        <img src="${IMG("trofeu")}" alt="">
        <b class="num">${n0(main.war_wins)}</b><span>vitórias em guerra</span>
        <small>${n0(main.war_losses)} derrotas · ${n0(main.war_ties)} empates</small>
      </div>`}
    </div>
  </section>`;
}

// ---------------------------------------------------------------------------
// Cartões de guerra (VS)
// ---------------------------------------------------------------------------
async function basesAbertas(w) {
  const { members, attacks } = await api.war(w.id);
  const best = {};
  for (const a of attacks) if (a.side === "clan") best[a.defender_tag] = Math.max(best[a.defender_tag] ?? 0, a.stars || 0);
  const ops = members.filter((m) => m.side === "opponent").sort((a, b) => a.map_position - b.map_position);
  const nossos = members.filter((m) => m.side !== "opponent");
  const per = w.war_type === "cwl" ? 1 : (w.attacks_per_member || 2);
  const usados = attacks.filter((a) => a.side === "clan").length;
  const abertas = ops.filter((m) => (best[m.player_tag] ?? 0) < 3)
    .map((m) => ({ pos: m.map_position, cv: m.th_level, nome: m.name, estrelas: best[m.player_tag] ?? 0, forca: m.forca }));
  const porCv = {};
  for (const b of abertas) porCv[b.cv] = (porCv[b.cv] || 0) + 1;
  return { abertas, total: ops.length, porCv, restantes: Math.max(0, nossos.length * per - usados) };
}

function faltamHTML(w, f) {
  if (!f.total) return "";
  const est = (n) => `<span class="fb-est">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span>`;
  const resumo = Object.entries(f.porCv).sort((a, b) => b[0] - a[0]).map(([cv, n]) => `${n}× CV${cv}`).join(" · ");
  return `<div class="faltam ${f.abertas.length ? "" : "ok"}">
    <div class="fb-h">
      <div><b class="num">${f.abertas.length ? `Faltam ${f.abertas.length} de ${f.total}` : "Todas fechadas!"}</b>
        <span>${f.abertas.length ? `bases para fechar com 3★ · ${resumo}` : `as ${f.total} bases já levaram 3 estrelas`}</span></div>
      <div class="fb-at"><b class="num">${f.restantes}</b><span>ataques nossos<br>ainda disponíveis</span></div>
    </div>
    ${f.abertas.length ? `<div class="fb-list">${f.abertas.map((b) => `<span class="fb-base s${b.estrelas}" title="${esc(b.nome || "")}">
      <b class="num">#${b.pos}</b><span>CV${b.cv}</span>${est(b.estrelas)}${b.forca != null ? `<small class="fb-forca num" title="Força da base: quanto heróis, laboratório, pets e equipamentos estão perto do máximo do CV">${Math.round(b.forca)}%</small>` : ""}</span>`).join("")}</div>
      <div class="fb-nota">#número = posição da base no mapa da guerra · estrelas = o melhor que já tiramos dela · % = força da base. <a class="hint" href="#/plano-guerra/${encodeURIComponent(w.id)}">Planejar quem ataca</a></div>` : ""}
  </div>`;
}

function warCard(w, clansByTag, faltam = null) {
  const live = ["preparation", "inWar"].includes(w.state);
  const cls = live ? "live" : w.result || "tie";
  const word = w.state === "preparation" ? "Preparação" : w.state === "inWar" ? "Em batalha" : { win: "Vitória", lose: "Derrota", tie: "Empate" }[w.result] || "—";
  const ours = clansByTag[w.clan_tag];
  const when = live
    ? (w.state === "inWar" ? `termina em ${left(new Date(w.end_time) - Date.now())}` : `começa em ${left(new Date(w.start_time) - Date.now())}`)
    : date(w.start_time);
  const tipo = w.war_type === "cwl" ? `Liga${w.cwl_round ? ` · rodada ${w.cwl_round}` : ""}` : w.war_type === "friendly" ? "Amistosa" : "Guerra";
  return `
  <a class="vs-card ${cls}" href="#/guerra/${encodeURIComponent(w.id)}">
    <div class="vs-top"><span>${esc(tipo)} · ${w.team_size}×${w.team_size}</span><span>${esc(when)}</span></div>
    <div class="vs-mid">
      <div class="vs-side">${badgeImg(ours?.badge_url, w.clan_name, "vs-badge")}<b>${esc(w.clan_name || "Nós")}</b></div>
      <div class="vs-score"><span class="num">${n0(w.clan_stars)}</span><i>VS</i><span class="num">${n0(w.opponent_stars)}</span></div>
      <div class="vs-side">${badgeImg(w.opponent_badge, w.opponent_name, "vs-badge")}<b>${esc(w.opponent_name || "?")}</b></div>
    </div>
    <div class="vs-foot"><span class="num">${pct(w.clan_destruction, 1)}</span><em class="vs-word">${esc(word)}</em><span class="num">${pct(w.opponent_destruction, 1)}</span></div>
    ${faltam?.total ? `<div class="vs-faltam">${faltam.abertas.length ? `Faltam <b>${faltam.abertas.length}</b> bases para 3★ · ${faltam.restantes} ataques restantes` : "Todas as bases fechadas com 3★"}</div>` : ""}
  </a>`;
}

// ---------------------------------------------------------------------------
// Coluna lateral
// ---------------------------------------------------------------------------
function myVillageCard(p, me) {
  if (!me?.tag) return `<section class="side-card sc-vila">
    <h3>Minha vila</h3>
    <p class="muted">Informe a sua vila para ver os seus heróis, troféus e estrelas aqui.</p>
    <a class="btn primary sm" href="#/identificar">Colocar a tag da minha vila</a></section>`;
  if (!p) return `<section class="side-card sc-vila"><h3>Minha vila</h3><p class="muted">Sua vila ainda não foi coletada.</p></section>`;
  const heroes = (p.heroes || []).filter((h) => h.max);
  return `<section class="side-card sc-vila">
    <h3>Minha vila</h3>
    <a class="mv-head" href="#/jogador/${encodeURIComponent(p.tag)}">
      ${thImg(p.th_level, 64)}
      <div><b class="mv-name">${esc(p.name)}</b><span class="muted">${esc(ROLE_LABEL[p.role] || "Membro")} · CV${esc(p.th_level)}</span></div>
    </a>
    <div class="mv-stats">
      <div><img src="${IMG("trofeu")}" alt=""><b class="num">${n0(p.trophies)}</b><span>troféus</span></div>
      <div><img src="${IMG("estrela")}" alt=""><b class="num">${n0(p.war_stars)}</b><span>estrelas</span></div>
      <div><img src="${IMG("gema")}" alt=""><b class="num">${n0(p.donations)}</b><span>doações</span></div>
    </div>
    ${heroes.length ? `<div class="mv-heroes">${heroes.map((h) => `
      <div class="mv-hero">${unitIcon(h.name, 34)}<div class="grow"><div class="mv-h-t"><span>${esc(nome(h.name))}</span><b class="num">${h.level}<small>/${h.max}</small></b></div>
        <div class="bar ${h.level >= h.max ? "" : ""}"><i style="width:${Math.min(100, (h.level / h.max) * 100)}%"></i></div></div></div>`).join("")}</div>` : ""}
    <a class="btn sm" href="#/vila">Abrir Minha vila</a>
  </section>`;
}

function eventsCard() {
  const now = new Date();
  const evs = [
    ["Liga de clãs", cwlWindow(now), "espadas", "#/cwl"],
    ["Ataques à capital", raidWindow(now), "mapa", "#/eventos"],
    ["Jogos do clã", gamesWindow(now), "gema", "#/eventos"],
  ].map(([t, w, ico, href]) => ({ t, ico, href, live: w.live, at: w.live ? w.end : w.start, w }))
    .sort((a, b) => (b.live - a.live) || (a.at - b.at));
  return `<section class="side-card sc-ev">
    <div class="sc-h"><h3>Próximos eventos</h3><a class="hint" href="#/eventos">calendário</a></div>
    <div class="ev-list">${evs.map((e) => {
      const prog = e.live ? Math.min(100, ((now - e.w.start) / (e.w.end - e.w.start)) * 100) : null;
      return `<a class="ev ${e.live ? "live" : ""}" href="${e.href}">
        <img src="${IMG(e.ico)}" alt="">
        <div class="grow"><b>${esc(e.t)}</b><span>${e.live ? `termina em <em>${left(e.at - now)}</em>` : `começa em <em>${left(e.at - now)}</em> · ${date(e.at)}`}</span>
          ${prog != null ? `<div class="bar"><i style="width:${prog}%"></i></div>` : ""}</div>
        ${e.live ? `<span class="ev-tag">Agora</span>` : ""}
      </a>`;
    }).join("")}</div>
  </section>`;
}

function chatCard(msgs, me) {
  const fmt = (d) => { const x = new Date(d); return Date.now() - x < 864e5 ? x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : x.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }); };
  const mine = (m) => (m.email || "").toLowerCase() === (me?.email || "").toLowerCase();
  const last = (msgs || []).slice(0, 5).reverse();
  return `<section class="side-card sc-chat">
    <div class="sc-h"><h3>Taverna</h3><a class="hint" href="#/taverna">abrir chat</a></div>
    <div class="ch-list" id="dashChat">${last.length ? last.map((m) => `<div class="ch-msg ${mine(m) ? "me" : ""}">
      <span class="ch-av">${esc((m.nome || "?")[0].toUpperCase())}</span>
      <div class="grow"><div class="ch-h"><b>${esc(m.nome || "Membro")}</b><small>${fmt(m.created_at)}</small></div><p>${esc(m.body)}</p></div></div>`).join("")
      : `<p class="muted">Ninguém falou nada ainda. Puxe o assunto.</p>`}</div>
    <form class="ch-form" id="dashChatForm"><input class="input" maxlength="500" placeholder="Mensagem para o clã" autocomplete="off" aria-label="Mensagem para o clã"><button class="btn primary sm">Enviar</button></form>
  </section>`;
}

// ---------------------------------------------------------------------------
// Atalhos ilustrados
// ---------------------------------------------------------------------------
const SHORTCUTS = [
  ["#/cwl", "Liga de clãs", "Grupo, rodadas e quem sobe", "espadas", "a-roxo"],
  ["#/layouts", "Layouts do clã", "Bases para copiar no jogo", "mapa", "a-verde"],
  ["#/cwl-bonus", "Bônus da liga", "Quem leva as medalhas", "trofeu", "a-ouro"],
  ["#/ferramentas", "Ferramentas", "Planejador, comparador e mais", "engrenagem", "a-azul"],
];

// ---------------------------------------------------------------------------
export async function overview(view, { clan, clans, clanTag, me }) {
  const { from, to } = periodRange("30");
  const now = new Date();
  const mFrom = new Date(now.getFullYear(), now.getMonth(), 1);
  const mTo = new Date(now.getTime() + 864e5);
  const mes = now.toLocaleDateString("pt-BR", { month: "long" });
  const [players, wars, stats, wars30, monthStats, cwlStats, mine, chat] = await Promise.all([
    api.players({ clan: clanTag }), api.wars({ limit: 8, clan: clanTag }),
    api.warStats({ from, to, types: ALL_TYPES, clan: clanTag }), api.wars({ from, to, clan: clanTag }),
    api.warStats({ from: mFrom, to: mTo, types: ALL_TYPES, clan: clanTag }),
    api.warStats({ from: mFrom, to: mTo, types: ["cwl"], clan: clanTag }),
    me?.tag ? api.player(me.tag).catch(() => null) : null,
    api.chat().catch(() => []),
  ]);
  // Guerra em batalha: bases do adversário que ainda não levaram 3 estrelas
  const emBatalha = wars.find((w) => w.state === "inWar");
  const faltam = emBatalha ? await basesAbertas(emBatalha).catch(() => null) : null;
  const showClan = !clanTag && clans.length > 1;
  const clansByTag = Object.fromEntries(clans.map((c) => [c.tag, c]));
  const membersOf = (c) => players.filter((p) => p.clan_tag === c.tag).length || (clanTag ? players.length : c.members);
  const sum = warSummary(wars30, stats);
  const dist = thDistribution(players);
  const avgTh = players.length ? players.reduce((a, p) => a + p.th_level, 0) / players.length : null;
  const minAtk = monthStats.some((s) => s.attacks_used >= 4) ? 4 : 1;
  const top = monthStats.filter((s) => s.attacks_used >= minAtk && s.in_clan)
    .sort((a, b) => (b.avg_stars ?? 0) - (a.avg_stars ?? 0) || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0)
      || (a.avg_duration ?? 1e9) - (b.avg_duration ?? 1e9)).slice(0, 5);
  const cwlRank = cwlStats.filter((s) => s.attacks_available > 0)
    .sort((a, b) => b.stars - a.stars || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0) || (b.avg_stars ?? 0) - (a.avg_stars ?? 0));
  const current = wars.find((w) => ["preparation", "inWar"].includes(w.state));
  const cards = wars.slice(0, 3);
  const heroClan = clan || (clans.length < 2 ? clans[0] : null);
  const strip = heroClan ? [heroClan] : clans;
  const donations = players.reduce((a, p) => a + (p.donations || 0), 0);

  setTimeout(() => ligaAtual(view.querySelector("#ligaAtual"), clanTag || clans[0]?.tag, clans), 0);
  view.innerHTML = `
  <div class="dash">
    <div class="dash-main">
      ${banner(heroClan, clans, membersOf, current)}

      <section class="dash-sec">
        <div class="ds-h"><h2>Últimas guerras</h2><a class="hint" href="#/guerras">histórico completo</a></div>
        ${faltam ? faltamHTML(emBatalha, faltam) : ""}
        ${cards.length ? `<div class="vs-row">${cards.map((w) => warCard(w, clansByTag, w === emBatalha ? faltam : null)).join("")}</div>`
          : `<div class="card">${empty("Nenhuma guerra registrada ainda", " Elas aparecem aqui conforme o coletor roda.")}</div>`}
      </section>

      <div id="ligaAtual"></div>

      <section class="medals">
        ${medal("Membros", n0(players.length), `${dist.length} níveis de CV`, "escudo")}
        ${medal("CV médio", n1(avgTh), `${dist[0]?.count ?? 0} no CV${dist[0]?.th ?? "—"}`, "mapa")}
        ${medal("Guerras em 30 dias", n0(sum.wars), `${sum.wins} vitórias · ${sum.losses} derrotas`, "espadas")}
        ${medal("Estrelas por ataque", n2(sum.avg_stars), `${pct(sum.triple_rate)} de triplas`, "estrela")}
      </section>

      <div class="grid g3">
        <div class="card card-trofeu">
          <div class="card-h"><h3>Top 5 de ${esc(mes)}</h3><a class="hint" href="#/guerras">ranking completo</a></div>
          <div class="list">
            ${top.length ? top.map((s, i) => `
              <a class="row" href="#/jogador/${encodeURIComponent(s.player_tag)}">
                <span class="medal m${i + 1}">${i + 1}</span>${th(s.th_level)}
                <div class="grow"><div class="title">${esc(s.name)}</div>
                  <div class="sub">${s.attacks_used} ataques · ${pct(s.avg_destruction, 1)} · ${pct(s.triple_rate)} triplas${showClan && s.clan_name ? ` · <span class="clan-pill">${esc(s.clan_name)}</span>` : ""}</div></div>
                <div class="score">${n2(s.avg_stars)}<span class="muted" style="font-size:13px"> ★</span></div>
              </a>`).join("") : empty(`Sem ataques em ${mes} ainda`)}
          </div>
          <div class="muted" style="font-size:12px;margin-top:8px">Média de estrelas no mês. Desempate: destruição, depois menor tempo.${minAtk > 1 ? ` Mínimo de ${minAtk} ataques.` : ""}</div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Jogadores por CV</h3><span class="hint">membros atuais</span></div>
          <div id="thchart"></div>
        </div>
      </div>

      <section class="dash-sec">
        <div class="ds-h"><h2>Atalhos</h2></div>
        <div class="shortcuts">${SHORTCUTS.map(([h, t, s, ico, cor]) => `
          <a class="sc-tile ${cor}" href="${h}"><img src="${IMG(ico)}" alt=""><b>${esc(t)}</b><span>${esc(s)}</span></a>`).join("")}</div>
      </section>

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
        : empty(`Sem guerras de liga registradas em ${mes}`, " A liga acontece no começo de cada mês.")}
      </div>

      <div class="card">
        <div class="card-h"><h3>Composição por CV</h3><span class="hint">médias do grupo</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>CV</th><th class="r">Jogadores</th><th class="r">Nível XP</th><th class="r">Heróis</th><th class="r">Troféus</th></tr></thead>
          <tbody>${dist.map((d) => `<tr><td>${th(d.th)}</td><td class="r">${d.count}</td><td class="r">${n0(d.avg_exp)}</td>
            <td class="r">${pct(d.heroes_pct)}</td><td class="r">${n0(d.avg_trophies)}</td></tr>`).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:10px">Heróis = soma dos níveis ÷ soma dos níveis máximos para o CV.</div>
      </div>
    </div>

    <aside class="dash-side">
      ${myVillageCard(mine, me)}
      ${eventsCard()}
      ${chatCard(chat, me)}
    </aside>

    <footer class="dash-strip">
      ${strip.length ? `
        <div><small>Nível do clã</small><b class="num">${strip.map((c) => n0(c.clan_level)).join(" · ")}</b></div>
        <div><small>Pontos do clã</small><b class="num">${n0(strip.reduce((a, c) => a + (c.clan_points || 0), 0))}</b></div>
        <div><small>Sequência de vitórias</small><b class="num">${strip.map((c) => n0(c.war_win_streak)).join(" · ")}</b></div>
        <div><small>Doações na temporada</small><b class="num">${n0(donations)}</b></div>
        <div><small>Liga de guerra</small><b>${strip.map((c) => esc(c.war_league || "—")).join(" · ")}</b></div>` : ""}
    </footer>
  </div>`;

  view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  barChart(view.querySelector("#thchart"), dist.slice().reverse().map((d) => ({
    label: `CV${d.th}`, short: String(d.th), value: d.count,
    tip: `<b>CV${d.th}</b> · ${d.count} jogador(es)`,
  })));

  overviewChatBind(view, me);
}

function overviewChatBind(view, me) {
  const form = view.querySelector("#dashChatForm");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = form.querySelector("input"), body = inp.value.trim();
    if (!body) return;
    inp.value = "";
    try {
      await api.sendChat(body);
      view.querySelector(".sc-chat").outerHTML = chatCard(await api.chat(), me);
      overviewChatBind(view, me);
    } catch (err) { inp.value = body; toast("Não enviou: " + err.message); }
  });
}

function medal(label, value, foot, ico) {
  return `<div class="medal-card"><img src="${IMG(ico)}" alt=""><div><span>${esc(label)}</span><b class="num">${value}</b><small>${esc(foot)}</small></div></div>`;
}

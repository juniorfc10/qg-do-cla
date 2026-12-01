// "Os melhores": destaque e prêmios do mês (ex.: os melhores de novembro) e o resumo do ano.
// Tudo calculado a partir dos ataques guardados: guerras normais, amistosas e da Liga, defesas e raides.
import { api } from "./api.js";
import { esc, n0, n2, pct, dur, th, empty } from "./ui.js";
import { scoreSeason, politicaPara } from "./cwlbonus.js";

const IMG = (n) => `img/vila/${n}.webp`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const st = { modo: "mes", ano: new Date().getFullYear(), mes: new Date().getMonth() };

/** Estatísticas por jogador num conjunto de guerras + raides */
function calcular({ wars, members, attacks, opps = [] }, raids, savedPol) {
  const jogadas = wars.filter((w) => ["inWar", "warEnded"].includes(w.state));
  const ids = new Set(jogadas.map((w) => w.id));
  const warOf = Object.fromEntries(jogadas.map((w) => [w.id, w]));
  const P = new Map();
  const get = (tag) => { if (!P.has(tag)) P.set(tag, { tag, name: tag, th: 0, atk: 0, stars: 0, destr: 0, triples: 0, up3: 0, down0: 0,
    durT: [], def: 0, defStars: 0, defHeld: 0, wars: new Set(), liga: 0, normal: 0, atkLiga: 0, atkNormal: 0, wLiga: new Set(), wNormal: new Set(),
    ptsLiga: 0, ptsNormal: 0, raidLoot: 0, raidAtk: 0, pontos: 0 }); return P.get(tag); };
  for (const m of members) if (ids.has(m.war_id)) { const p = get(m.player_tag); p.name = m.name || p.name; p.th = Math.max(p.th, m.th_level || 0); }
  for (const a of attacks) {
    if (!ids.has(a.war_id)) continue;
    if (a.side === "clan") {
      const p = get(a.attacker_tag);
      p.atk++; p.stars += a.stars || 0; p.destr += +a.destruction || 0; p.wars.add(a.war_id);
      if (warOf[a.war_id]?.war_type === "cwl") { p.liga += a.stars || 0; p.atkLiga++; p.wLiga.add(a.war_id); }
      else { p.normal += a.stars || 0; p.atkNormal++; p.wNormal.add(a.war_id); }
      if (a.stars === 3) { p.triples++; if (a.duration > 0) p.durT.push(a.duration); }
      if (a.attacker_th && a.defender_th) {
        if (a.defender_th > a.attacker_th && a.stars === 3) p.up3++;
        if (a.defender_th < a.attacker_th && a.stars < 3) p.down0++;
      }
    } else if (a.defender_tag) {
      const p = get(a.defender_tag);
      p.def++; p.defStars += a.stars || 0; if ((a.stars || 0) < 3) p.defHeld++;
    }
  }
  for (const r of raids) { const p = get(r.player_tag); if (p.name === p.tag) p.name = r.name || p.name; p.raidLoot += r.looted || 0; p.raidAtk += r.attacks || 0; }
  // pontos pelas regras do clã: Liga com a regra da Liga, o resto com a regra das guerras normais
  const lig = jogadas.filter((w) => w.war_type === "cwl"), nor = jogadas.filter((w) => w.war_type !== "cwl");
  for (const [ws, modo] of [[lig, "liga"], [nor, "normal"]]) {
    if (!ws.length) continue;
    const wi = new Set(ws.map((w) => w.id));
    const sc = scoreSeason({ wars: ws, members: members.filter((m) => wi.has(m.war_id)), attacks: attacks.filter((a) => wi.has(a.war_id) && a.side === "clan"), opps: opps.filter((o) => wi.has(o.war_id)) }, politicaPara(savedPol, modo));
    for (const s of sc) {
      const p = get(s.tag); p.pontos += s.score; p.missed = (p.missed || 0) + (s.missed || 0);
      if (modo === "liga") { p.ptsLiga += s.score; p.missLiga = s.missed || 0; } else { p.ptsNormal += s.score; p.missNormal = s.missed || 0; }
    }
  }
  return [...P.values()].map((p) => ({ ...p, guerras: p.wars.size, gLiga: p.wLiga.size, gNormal: p.wNormal.size, aprov: p.atk ? (p.stars / (p.atk * 3)) * 100 : null,
    durMed: p.durT.length ? p.durT.reduce((a, x) => a + x, 0) / p.durT.length : null, defMed: p.def ? p.defStars / p.def : null }));
}

// prêmios: [chave, título, ícone, como pontua, filtro mínimo, ordenação, valor exibido, rodapé]
const PREMIOS = [
  ["estrelas", "Mais estrelas", "estrela", (l) => l.filter((p) => p.stars), (a, b) => b.stars - a.stars || (b.aprov ?? 0) - (a.aprov ?? 0), (p) => `${n0(p.stars)} ★`, (p) => `${p.atk} ataques`],
  ["aprov", "Melhor aproveitamento", "trofeu", (l, min) => l.filter((p) => p.atk >= min), (a, b) => b.aprov - a.aprov || b.atk - a.atk, (p) => `${Math.round(p.aprov)}%`, (p) => `${p.stars}★ em ${p.atk} ataques`],
  ["triplas", "Rei das triplas", "espadas", (l) => l.filter((p) => p.triples), (a, b) => b.triples - a.triples || (b.aprov ?? 0) - (a.aprov ?? 0), (p) => `${n0(p.triples)} triplas`, (p) => `${pct(p.atk ? p.triples / p.atk * 100 : 0)} dos ataques`],
  ["up3", "Matador de CV acima", "escudo", (l) => l.filter((p) => p.up3), (a, b) => b.up3 - a.up3 || b.triples - a.triples, (p) => `${n0(p.up3)} triplas`, () => "em CV maior que o seu"],
  ["rapido", "Mais rápido", "gema", (l, min) => l.filter((p) => p.durT.length >= Math.max(2, Math.ceil(min / 2))), (a, b) => a.durMed - b.durMed, (p) => dur(p.durMed), (p) => `média de ${p.durT.length} triplas`],
  ["defesa", "Muralha (defesa)", "escudo", (l, min) => l.filter((p) => p.def >= Math.max(2, Math.ceil(min / 2))), (a, b) => a.defMed - b.defMed || b.def - a.def, (p) => `${n2(p.defMed)}★`, (p) => `cedidas por ataque · ${p.def} defesas`],
  ["liga", "Craque da Liga", "trofeu", (l) => l.filter((p) => p.liga), (a, b) => b.liga - a.liga || (b.aprov ?? 0) - (a.aprov ?? 0), (p) => `${n0(p.liga)} ★`, () => "estrelas na Liga de Clãs"],
  ["raide", "Saqueador da capital", "mapa", (l) => l.filter((p) => p.raidLoot), (a, b) => b.raidLoot - a.raidLoot, (p) => n0(p.raidLoot), (p) => `ouro da capital · ${p.raidAtk} ataques`],
];

function premiosHTML(lista, minAtk) {
  return `<div class="mh-grid">${PREMIOS.map(([k, t, ico, filtro, ord, val, rod]) => {
    const top = filtro(lista, minAtk).sort(ord).slice(0, 3);
    return `<div class="mh-card">
      <div class="mh-h"><img src="${IMG(ico)}" alt=""><b>${esc(t)}</b></div>
      ${top.length ? `<a class="mh-win" href="#/jogador/${encodeURIComponent(top[0].tag)}"><span class="mh-nl"><span class="mh-nome">${esc(top[0].name)}</span> ${top[0].th ? th(top[0].th) : ""}</span>
        <span class="mh-val num">${val(top[0])}</span><small>${esc(rod(top[0]))}</small></a>
        ${top.slice(1).map((p, i) => `<div class="mh-sub"><span>${i + 2}º ${esc(p.name)}</span><b class="num">${val(p)}</b></div>`).join("")}`
        : `<div class="muted" style="font-size:13px">Ninguém ainda</div>`}
    </div>`;
  }).join("")}</div>`;
}

const kp = (l, v, f) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value num">${v}</div><div class="foot">${esc(f)}</div></div>`;

export async function melhores(view, { clanTag, clans }) {
  const ano = st.ano, mesI = st.mes, porMes = st.modo === "mes";
  const from = porMes ? new Date(ano, mesI, 1) : new Date(ano, 0, 1);
  const to = porMes ? new Date(ano, mesI + 1, 1) : new Date(ano + 1, 0, 1);
  const titulo = porMes ? `Os melhores de ${MESES[mesI]}` : `Os melhores de ${ano}`;
  const polClan = clanTag || clans[0]?.tag;

  // meses disponíveis (até o mês atual)
  const hoje = new Date();
  const opMeses = []; for (let d = new Date(hoje.getFullYear(), hoje.getMonth(), 1), i = 0; i < 18; i++, d = new Date(d.getFullYear(), d.getMonth() - 1, 1)) opMeses.push([d.getFullYear(), d.getMonth()]);
  const head = `<div class="topbar"><div><h1>${esc(titulo[0].toUpperCase() + titulo.slice(1))}</h1>
      <div class="sub">Guerras normais, amistosas e da Liga, defesas e raides${!clanTag && clans.length > 1 ? " · os dois clãs" : ""}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <div class="seg" style="margin:0"><button data-modo="mes" class="${porMes ? "on" : ""}">Mês</button><button data-modo="ano" class="${porMes ? "" : "on"}">Ano</button></div>
      ${porMes ? `<select class="select" id="mhMes">${opMeses.map(([y, m]) => `<option value="${y}-${m}" ${y === ano && m === mesI ? "selected" : ""}>${MESES[m][0].toUpperCase() + MESES[m].slice(1)} ${y}</option>`).join("")}</select>`
        : `<select class="select" id="mhAno">${[hoje.getFullYear(), hoje.getFullYear() - 1].map((y) => `<option ${y === ano ? "selected" : ""}>${y}</option>`).join("")}</select>`}
    </div></div>`;
  view.innerHTML = `<div class="stack">${head}<div class="card"><div class="muted">Somando os ataques de ${porMes ? MESES[mesI] : ano}…</div></div></div>`;
  const bind = () => {
    view.querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => { st.modo = b.dataset.modo; melhores(view, { clanTag, clans }); }));
    view.querySelector("#mhMes")?.addEventListener("change", (e) => { const [y, m] = e.target.value.split("-").map(Number); st.ano = y; st.mes = m; melhores(view, { clanTag, clans }); });
    view.querySelector("#mhAno")?.addEventListener("change", (e) => { st.ano = +e.target.value; melhores(view, { clanTag, clans }); });
  };
  bind();

  const [wars, players, raids, savedPol] = await Promise.all([
    api.wars({ from, to, clan: clanTag, limit: 1000 }), api.players({ clan: clanTag }).catch(() => []),
    api.raidsRange(clanTag, from, to).catch(() => []), api.bonusPolicy?.(polClan).catch(() => null),
  ]);
  const jogadas = wars.filter((w) => ["inWar", "warEnded"].includes(w.state));
  if (!jogadas.length) { view.innerHTML = `<div class="stack">${head}<div class="card">${empty(`Nenhuma guerra em ${porMes ? MESES[mesI] : ano}`, " Escolha outro período acima.")}</div></div>`; bind(); return; }
  const data = await api.warDataMany(jogadas.map((w) => w.id));
  const atuais = new Set(players.map((p) => p.tag));
  const todos = calcular({ wars: jogadas, ...data }, raids, savedPol);
  const lista = todos.filter((p) => atuais.has(p.tag) && (p.atk || p.raidLoot || p.def));
  const minAtk = porMes ? 4 : 15;
  const ranking = lista.filter((p) => p.atk).sort((a, b) => b.pontos - a.pontos || b.stars - a.stars);
  const mvp = ranking[0];
  const fim = jogadas.filter((w) => w.state === "warEnded");
  const vit = fim.filter((w) => w.result === "win").length, der = fim.filter((w) => w.result === "lose").length;
  const atkC = data.attacks.filter((a) => a.side === "clan");
  const ligaIds = new Set(jogadas.filter((w) => w.war_type === "cwl").map((w) => w.id));
  const nLiga = ligaIds.size, atkL = atkC.filter((a) => ligaIds.has(a.war_id));
  const aprovC = atkC.length ? atkC.reduce((a, x) => a + (x.stars || 0), 0) / (atkC.length * 3) * 100 : null;

  // ano: destaque de cada mês (pela pontuação)
  let porMesHTML = "";
  if (!porMes) {
    const meses = [];
    for (let m = 0; m < 12; m++) {
      const a = new Date(ano, m, 1), b = new Date(ano, m + 1, 1);
      const ws = jogadas.filter((w) => new Date(w.start_time) >= a && new Date(w.start_time) < b);
      if (!ws.length) continue;
      const wi = new Set(ws.map((w) => w.id));
      const l = calcular({ wars: ws, members: data.members.filter((x) => wi.has(x.war_id)), attacks: data.attacks.filter((x) => wi.has(x.war_id)), opps: (data.opps || []).filter((x) => wi.has(x.war_id)) },
        raids.filter((r) => new Date(r.start_time) >= a && new Date(r.start_time) < b), savedPol)
        .filter((p) => p.atk).sort((x, y) => y.pontos - x.pontos || y.stars - x.stars);
      if (l[0]) meses.push({ m, p: l[0], n: ws.length });
    }
    const vezes = {}; for (const x of meses) vezes[x.p.tag] = (vezes[x.p.tag] || 0) + 1;
    porMesHTML = meses.length ? `<div class="card"><div class="card-h"><h3>Destaque de cada mês</h3><span class="hint">pela pontuação das regras do clã</span></div>
      <div class="mh-meses">${meses.map((x) => `<button class="mh-mes" data-ir="${ano}-${x.m}"><small>${esc(MESES[x.m])}</small><b>${esc(x.p.name)}</b>
        <span class="num">${n0(x.p.pontos)} pts · ${x.p.stars}★${vezes[x.p.tag] > 1 ? ` · ${vezes[x.p.tag]}× no ano` : ""}</span></button>`).join("")}</div></div>` : "";
  }

  view.innerHTML = `<div class="stack">${head}
    ${mvp ? `<section class="mh-mvp">
      <div class="mh-mvp-art" aria-hidden="true"></div>
      <img class="mh-mvp-ico" src="${IMG("trofeu")}" alt="">
      <div class="mh-mvp-t"><small>${porMes ? `Jogador destaque de ${esc(MESES[mesI])}` : `Jogador destaque de ${ano}`}</small>
        <a href="#/jogador/${encodeURIComponent(mvp.tag)}" class="mh-mvp-n">${esc(mvp.name)}</a>
        <span>${n0(mvp.pontos)} pontos · ${mvp.stars}★ em ${mvp.atk} ataques${mvp.atkLiga && mvp.atkNormal ? ` (${mvp.atkLiga} na Liga + ${mvp.atkNormal} em guerras)` : ""} · ${Math.round(mvp.aprov)}% de aproveitamento · ${mvp.triples} triplas</span></div>
      <div class="mh-pod">${ranking.slice(1, 3).map((p, i) => `<a href="#/jogador/${encodeURIComponent(p.tag)}"><span class="medal m${i + 2}">${i + 2}</span><b>${esc(p.name)}</b><small class="num">${n0(p.pontos)} pts</small></a>`).join("")}</div>
    </section>` : ""}
    <div class="kpis">
      ${kp("Guerras", n0(jogadas.length), `${nLiga} da Liga · ${jogadas.length - nLiga} normais · ${vit}V · ${der}D`)}
      ${kp("Estrelas do clã", `${n0(atkC.reduce((a, x) => a + (x.stars || 0), 0))} ★`, `${n0(atkC.length)} ataques · Liga ${n0(atkL.reduce((a, x) => a + (x.stars || 0), 0))}★ · normais ${n0(atkC.length - atkL.length ? atkC.filter((a) => !ligaIds.has(a.war_id)).reduce((a, x) => a + (x.stars || 0), 0) : 0)}★`)}
      ${kp("Aproveitamento do clã", aprovC == null ? "—" : `${Math.round(aprovC)}%`, `${n0(atkC.filter((a) => a.stars === 3).length)} triplas${atkL.length ? ` · Liga ${Math.round(atkL.reduce((a, x) => a + (x.stars || 0), 0) / (atkL.length * 3) * 100)}%` : ""}`)}
      ${kp("Ouro da capital", n0(raids.reduce((a, r) => a + (r.looted || 0), 0)), `${new Set(raids.map((r) => r.start_time)).size} fim(ns) de semana de raide`)}
    </div>
    ${porMesHTML}
    <div class="ds-h"><h2>Prêmios ${porMes ? `de ${esc(MESES[mesI])}` : `de ${ano}`}</h2></div>
    ${premiosHTML(lista, minAtk)}
    <div class="card"><div class="card-h"><h3>Classificação geral</h3><span class="hint">pontos pelas regras do clã (Liga + guerras)</span></div>
      ${ranking.length ? `<div class="table-wrap"><table>
        <thead><tr><th class="r">#</th><th class="sticky-col">Jogador</th><th class="r">Pontos</th><th class="r">Pts Liga</th><th class="r">Pts guerras</th>
          <th class="r">Guerras<br><small>Liga · normal</small></th><th class="r">Ataques<br><small>Liga · normal</small></th><th class="r">Estrelas<br><small>Liga · normal</small></th><th class="r">Total ★</th><th class="r">Aproveit.</th><th class="r">Triplas</th><th class="r">3★ CV ↑</th><th class="r">Sem 3★ CV ↓</th><th class="r">Perdidos</th><th class="r">Defesa</th><th class="r">Capital</th></tr></thead>
        <tbody>${ranking.map((p, i) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(p.tag)}">
          <td class="r">${i < 3 ? `<span class="medal m${i + 1}">${i + 1}</span>` : `<span class="muted">${i + 1}</span>`}</td>
          <td class="sticky-col"><span class="pname">${esc(p.name)}</span> ${p.th ? th(p.th) : ""}</td>
          <td class="r"><b>${n0(p.pontos)}</b></td><td class="r">${p.gLiga ? n0(p.ptsLiga) : "—"}</td><td class="r">${p.gNormal ? n0(p.ptsNormal) : "—"}</td>
          <td class="r">${p.gLiga} · ${p.gNormal}</td><td class="r">${p.atkLiga} · ${p.atkNormal}</td><td class="r">${p.liga} · ${p.normal}</td><td class="r"><b>${p.stars}★</b></td>
          <td class="r">${p.aprov == null ? "—" : Math.round(p.aprov) + "%"}</td><td class="r">${p.triples}</td>
          <td class="r">${p.up3 ? `<span class="good-txt">${p.up3}</span>` : "0"}</td><td class="r">${p.down0 ? `<span class="bad-txt">${p.down0}</span>` : "0"}</td>
          <td class="r ${p.missed ? "bad-txt" : ""}">${p.missed || 0}</td><td class="r">${p.defMed == null ? "—" : `${n2(p.defMed)}★`}</td><td class="r">${p.raidLoot ? n0(p.raidLoot) : "—"}</td></tr>`).join("")}</tbody>
      </table></div>` : empty("Ninguém atacou no período")}
      <div class="muted" style="font-size:12px;margin-top:10px">Só membros atuais. Pontos = pontos da Liga (regra da Liga) + pontos das guerras normais e amistosas (regra das guerras), em Ajustes → Regras de pontuação. Ataques e estrelas somam as duas.
        Aproveitamento = estrelas feitas ÷ possíveis. Defesa = média de estrelas que o adversário tirou de você. Prêmios de aproveitamento pedem pelo menos ${minAtk} ataques.</div>
    </div>
  </div>`;
  bind();
  view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  view.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => { const [y, m] = b.dataset.ir.split("-").map(Number); st.modo = "mes"; st.ano = y; st.mes = m; melhores(view, { clanTag, clans }); }));
}

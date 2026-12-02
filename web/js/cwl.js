// CWL Intel + CWL Dash (estilo ClashOS): classificação do grupo, estimativa de medalhas, chance de promoção
// (simulação das rodadas que faltam), fraquezas de cada adversário nos 7 dias e o desempenho do nosso clã.
import { api } from "./api.js";
import { esc, n0, n1, n2, pct, th, starsHtml, empty, date, dur } from "./ui.js";
import { scoreSeason, politicaPara, nomePolitica } from "./cwlbonus.js";

const spinnerTxt = () => `<div class="card"><div class="muted">Carregando a Liga…</div></div>`;

/** Liga montada só com as nossas guerras da temporada (quando o grupo com os 8 clãs não foi guardado) */
async function ligaPelasGuerras(box, tag, vazio) {
  const seasons = await api.cwlSeasons(tag).catch(() => []);
  if (!seasons.length) { box.innerHTML = vazio(); return; }
  let season = seasons[0];
  const draw = async () => {
    box.innerHTML = spinnerTxt();
    const [data, saved] = await Promise.all([api.cwlSeason(tag, season), api.bonusPolicy?.(tag).catch(() => null)]);
    const ws = data.wars.slice().sort((a, b) => (a.cwl_round ?? 0) - (b.cwl_round ?? 0));
    const fim = ws.filter((w) => w.state === "warEnded");
    const vit = fim.filter((w) => w.result === "win").length, der = fim.filter((w) => w.result === "lose").length, emp = fim.filter((w) => w.result === "tie").length;
    const at = data.attacks;
    const estrelas = ws.reduce((a, w) => a + (w.clan_stars || 0), 0), contra = ws.reduce((a, w) => a + (w.opponent_stars || 0), 0);
    const aprov = at.length ? (at.reduce((a, x) => a + (x.stars || 0), 0) / (at.length * 3)) * 100 : null;
    const pol = politicaPara(saved, "liga");
    const rank = scoreSeason(data, pol);
    const tempo = {}; for (const a of at) if (a.duration) { (tempo[a.attacker_tag] ||= []).push(a.duration); }
    const kp = (l, v, f) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value num">${v}</div><div class="foot">${esc(f)}</div></div>`;
    const res = { win: ["Vitória", "win"], lose: ["Derrota", "lose"], tie: ["Empate", "tie"] };
    box.innerHTML = `<div class="stack">
      <div class="demo-banner" style="margin:0">Liga de ${esc(season)} montada pelas nossas ${ws.length} guerras. A classificação com os 8 clãs do grupo aparece a partir da próxima Liga, quando o coletor guarda o grupo inteiro.</div>
      ${seasons.length > 1 ? `<select class="select" id="lsea" style="align-self:flex-start;width:auto">${seasons.map((x) => `<option ${x === season ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>` : ""}
      <div class="kpis">
        ${kp("Resultado", `${vit}V · ${der}D${emp ? ` · ${emp}E` : ""}`, `${ws.length} de 7 rodadas`)}
        ${kp("Estrelas", `${n0(estrelas)} ★`, `${n0(contra)} contra`)}
        ${kp("Aproveitamento", aprov == null ? "—" : `${Math.round(aprov)}%`, `${at.filter((a) => a.stars === 3).length} triplas em ${at.length} ataques`)}
        ${kp("Destruição média", pct(ws.length ? ws.reduce((a, w) => a + (+w.clan_destruction || 0), 0) / ws.length : null, 1), "por rodada")}
      </div>
      <div class="card"><div class="card-h"><h3>Rodadas</h3></div>
        <div class="hist-wars">${ws.map((w) => { const [rt, rc] = res[w.result] || [w.state === "inWar" ? "Em batalha" : w.state === "preparation" ? "Preparação" : "—", "live"]; return `
          <a class="hist-war ${w.state === "warEnded" ? rc : "live"}" href="#/guerra/${encodeURIComponent(w.id)}">
            <span class="hw-r">Rodada ${w.cwl_round ?? "?"} · ${date(w.start_time)}</span><b class="hw-n">vs ${esc(w.opponent_name || "?")}</b>
            <span class="hw-s num">${n0(w.clan_stars)} × ${n0(w.opponent_stars)}</span><span class="hw-d">${pct(w.clan_destruction, 1)} × ${pct(w.opponent_destruction, 1)}</span>
            <em class="hw-t">${rt}</em></a>`; }).join("")}</div></div>
      <div class="card"><div class="card-h"><h3>Jogadores na Liga</h3><span class="hint">regra: ${esc(nomePolitica(pol))}${pol.media ? " (pela média)" : ""}</span></div>
        ${rank.length ? `<div class="table-wrap"><table>
          <thead><tr><th class="r">#</th><th class="sticky-col">Jogador</th><th class="r">Pontos</th><th class="r">Aproveit.</th><th class="r">Estrelas</th><th class="r">Triplas</th><th class="r">Ataques</th><th class="r">Perdidos</th><th class="r">Destr. média</th><th class="r">Tempo</th><th class="r">CV acima</th>
            ${ws.map((w) => `<th class="r">R${w.cwl_round ?? "?"}</th>`).join("")}</tr></thead>
          <tbody>${rank.map((p, i) => { const t = tempo[p.tag]; return `<tr class="click" data-href="#/jogador/${encodeURIComponent(p.tag)}">
            <td class="r">${i < 3 ? `<span class="medal m${i + 1}">${i + 1}</span>` : `<span class="muted">${i + 1}</span>`}</td>
            <td class="sticky-col"><span class="pname">${esc(p.name)}</span> ${th(p.th)}</td>
            <td class="r"><b>${p.score}</b></td><td class="r">${p.aprov == null ? "—" : Math.round(p.aprov) + "%"}</td><td class="r">${p.stars}★</td><td class="r">${p.triples}</td>
            <td class="r">${p.attacks}/${p.listed}</td><td class="r ${p.missed ? "bad-txt" : ""}">${p.missed}</td><td class="r">${pct(p.avgDestr, 1)}</td>
            <td class="r">${t ? dur(t.reduce((a, x) => a + x, 0) / t.length) : "—"}</td><td class="r">${p.upN}</td>
            ${ws.map((w) => { const r = p.rounds[w.cwl_round]; return `<td class="r">${!r ? `<span class="muted">·</span>` : r.miss ? `<span class="bad-txt">✕</span>` : `<span title="${pct(r.p, 0)}">${"★".repeat(r.s || 0) || "0"}</span>`}</td>`; }).join("")}</tr>`; }).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:8px">· = não foi escalado na rodada · ✕ = escalado e não atacou. A pontuação segue a regra da Liga definida na <a class="hint" href="#/cwl-bonus">Calculadora de bônus</a>.</div>`
        : empty("Nenhum ataque ainda")}
      </div></div>`;
    box.querySelector("#lsea")?.addEventListener("change", (e) => { season = e.target.value; draw(); });
    box.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  };
  draw();
}

const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

// Medalhas por posição (1º a 8º) e valor de cada bônus, por liga (grupo de 8 clãs)
const MEDALS = {
  "Bronze III": [46, 44, 42, 40, 38, 36, 34, 32, 42], "Bronze II": [58, 56, 54, 52, 50, 48, 46, 44, 45], "Bronze I": [70, 68, 66, 64, 62, 60, 58, 56, 48],
  "Silver III": [88, 85, 82, 79, 76, 73, 70, 67, 51], "Silver II": [106, 103, 100, 97, 94, 91, 88, 85, 54], "Silver I": [124, 121, 118, 115, 112, 109, 106, 103, 57],
  "Gold III": [148, 144, 140, 136, 132, 128, 124, 120, 60], "Gold II": [172, 168, 164, 160, 156, 152, 148, 144, 63], "Gold I": [196, 192, 188, 184, 180, 176, 172, 168, 66],
  "Crystal III": [220, 216, 212, 208, 204, 200, 196, 192, 69], "Crystal II": [244, 240, 236, 232, 228, 224, 220, 216, 72], "Crystal I": [274, 269, 264, 259, 254, 249, 244, 239, 75],
  "Master III": [304, 299, 294, 289, 284, 279, 274, 269, 78], "Master II": [334, 329, 324, 319, 314, 309, 304, 299, 81], "Master I": [364, 359, 354, 349, 344, 339, 334, 329, 84],
  "Champion III": [388, 384, 380, 376, 372, 368, 364, 360, 87], "Champion II": [412, 408, 404, 400, 396, 392, 388, 384, 90], "Champion I": [436, 432, 428, 424, 420, 416, 412, 408, 93],
};
const ORDER = Object.keys(MEDALS);
const PT = { Bronze: "Bronze", Silver: "Prata", Gold: "Ouro", Crystal: "Cristal", Master: "Mestre", Champion: "Campeão" };
/** Promovidos / rebaixados num grupo de 8 */
function promo(lg) {
  if (!lg) return [2, 2];
  if (lg === "Bronze III") return [3, 0];
  if (lg.startsWith("Bronze")) return [3, 1];
  if (lg === "Silver III") return [2, 1];
  if (lg === "Master I" || lg.startsWith("Champion")) return [1, 2];
  return [2, 2];
}
/** "Crystal League I", "Cristal I", "Liga Cristal II" → "Crystal I" */
export function normLeague(s) {
  if (!s) return null;
  const t = String(s).toLowerCase();
  const tier = [["bronze", "Bronze"], ["silver", "Silver"], ["prata", "Silver"], ["gold", "Gold"], ["ouro", "Gold"], ["crystal", "Crystal"], ["cristal", "Crystal"],
    ["master", "Master"], ["mestre", "Master"], ["champion", "Champion"], ["campe", "Champion"]].find(([k]) => t.includes(k))?.[1];
  const rom = (t.match(/\b(iii|ii|i)\b/) || [])[1];
  return tier && rom ? `${tier} ${rom.toUpperCase()}` : null;
}
const ptLeague = (lg) => (lg ? lg.replace(/^\w+/, (w) => PT[w] || w) : "—");
const share = (stars) => Math.min(1, 0.2 + 0.1 * stars);

/** Junta as guerras do grupo: classificação, estatísticas por clã e por jogador */
export function groupStats(g, ourTag) {
  const clans = new Map((g.clans || []).map((c) => [c.tag, { ...c, stars: 0, destr: 0, wins: 0, losses: 0, ties: 0, played: 0,
    atk: 0, atkStars: 0, atkDestr: 0, triples: 0, missed: 0, slots: 0, defN: 0, defStars: 0, defTriples: 0, lineup: new Map(), remaining: [] }]));
  const wars = Object.entries(g.wars || {}).map(([tag, w]) => ({ tag, ...w })).sort((a, b) => a.r - b.r);
  const players = new Map();
  for (const w of wars) {
    const sides = [w.a, w.b];
    const live = w.state === "inWar" || w.state === "warEnded";
    for (const [i, s] of sides.entries()) {
      const c = clans.get(s.tag), o = sides[1 - i];
      if (!c) continue;
      if (!live) { c.remaining.push({ w, opp: o.tag }); continue; }
      const winBonus = w.state === "warEnded" && (s.stars > o.stars || (s.stars === o.stars && +s.destr > +o.destr)) ? 10 : 0;
      c.stars += (s.stars || 0) + winBonus;
      c.destr += +s.destr || 0;
      if (w.state === "warEnded") {
        c.played++;
        if (winBonus) c.wins++; else if (s.stars === o.stars && +s.destr === +o.destr) c.ties++; else c.losses++;
      } else c.remaining.push({ w, opp: o.tag, live: true });
      for (const m of s.m || []) {
        c.slots++;
        c.lineup.set(m.tag, m.th);
        if (!m.atk.length && w.state === "warEnded") c.missed++;
        for (const a of m.atk) { c.atk++; c.atkStars += a.s; c.atkDestr += +a.p; if (a.s === 3) c.triples++; }
        if (s.tag === ourTag) {
          if (!players.has(m.tag)) players.set(m.tag, { tag: m.tag, name: m.name, th: m.th, rounds: {}, stars: 0, destr: 0, atk: 0, missed: 0, defN: 0, defStars: 0 });
          const p = players.get(m.tag);
          p.name = m.name; p.th = m.th;
          const a = m.atk[0];
          p.rounds[w.r] = a ? { s: a.s, p: +a.p } : w.state === "warEnded" ? { miss: true } : { wait: true };
          if (a) { p.stars += a.s; p.destr += +a.p; p.atk++; }
          else if (w.state === "warEnded") p.missed++;
        }
      }
      // defesa: ataques do outro lado
      for (const m of o.m || []) for (const a of m.atk) {
        c.defN++; c.defStars += a.s; if (a.s === 3) c.defTriples++;
        if (s.tag === ourTag && players.has(a.d)) { const p = players.get(a.d); p.defN++; p.defStars += a.s; }
      }
    }
  }
  for (const c of clans.values()) c.ths = [...c.lineup.values()];
  const table = [...clans.values()].sort((a, b) => b.stars - a.stars || b.destr - a.destr);
  table.forEach((c, i) => { c.pos = i + 1; });
  return { table, wars, players: [...players.values()], rounds: g.rounds || 7 };
}

/** Monte Carlo das guerras que faltam: chance de promoção / permanência / rebaixamento e posição esperada */
function simulate(table, lg, ourTag, runs = 3000) {
  const [up, down] = promo(lg);
  const rate = (c) => (c.atk ? c.atkStars / c.atk : 2) - (c.defN ? (c.defStars / c.defN - 2) * 0.5 : 0);
  const pending = new Map();
  for (const c of table) for (const r of c.remaining) pending.set(r.w.tag, r.w);
  const res = { up: 0, stay: 0, down: 0, pos: Array(table.length).fill(0) };
  const idx = new Map(table.map((c, i) => [c.tag, i]));
  for (let k = 0; k < runs; k++) {
    const stars = table.map((c) => c.stars), destr = table.map((c) => c.destr);
    for (const w of pending.values()) {
      const ia = idx.get(w.a.tag), ib = idx.get(w.b.tag);
      if (ia == null || ib == null) continue;
      const size = w.size || 15;
      const sa = Math.max(w.a.stars || 0, Math.round(size * Math.min(3, Math.max(0.3, rate(table[ia]) + (Math.random() - 0.5) * 0.9))));
      const sb = Math.max(w.b.stars || 0, Math.round(size * Math.min(3, Math.max(0.3, rate(table[ib]) + (Math.random() - 0.5) * 0.9))));
      const da = Math.min(100, (sa / (size * 3)) * 100 + Math.random() * 8), db = Math.min(100, (sb / (size * 3)) * 100 + Math.random() * 8);
      const addA = sa - (w.state === "inWar" ? w.a.stars || 0 : 0), addB = sb - (w.state === "inWar" ? w.b.stars || 0 : 0);
      stars[ia] += addA + (sa > sb || (sa === sb && da > db) ? 10 : 0);
      stars[ib] += addB + (sb > sa || (sa === sb && db > da) ? 10 : 0);
      destr[ia] += da - (w.state === "inWar" ? +w.a.destr || 0 : 0); destr[ib] += db - (w.state === "inWar" ? +w.b.destr || 0 : 0);
    }
    const order = table.map((_, i) => i).sort((x, y) => stars[y] - stars[x] || destr[y] - destr[x]);
    const pos = order.indexOf(idx.get(ourTag));
    res.pos[pos]++;
    if (pos < up) res.up++; else if (pos >= table.length - down && table.length === 8) res.down++; else res.stay++;
  }
  return { up: (res.up / runs) * 100, stay: (res.stay / runs) * 100, down: (res.down / runs) * 100,
    expPos: res.pos.reduce((s, n, i) => s + n * (i + 1), 0) / runs, dist: res.pos.map((n) => (n / runs) * 100), pending: pending.size, upN: up, downN: down };
}

/** Níveis de CV de cada clã do grupo + força das vilas (heróis, laboratório, pets e equipamentos) */
function nivelGrupo(data, tagSel, size) {
  const cls = (data?.clans || []).filter((c) => c.members?.length);
  if (!cls.length) return "";
  const todos = cls.flatMap((c) => c.members.map((m) => m.th || 0));
  const maxTh = Math.max(...todos);
  const cols = Array.from({ length: 5 }, (_, i) => maxTh - i).filter((t) => t > 0);
  const minCol = cols[cols.length - 1];
  const media = (xs) => xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
  const linhas = cls.map((c) => {
    const ms = c.members;
    const cont = cols.map((t) => ms.filter((m) => m.th === t).length);
    const abaixo = ms.filter((m) => m.th < minCol).length;
    const comF = ms.filter((m) => m.f != null);
    // poder da escalação: as N vilas mais fortes pelo CV efetivo (N = tamanho da guerra)
    const top = comF.map((m) => +m.cv || m.th).sort((a, b) => b - a).slice(0, size);
    return { c, ms, cont, abaixo, forca: media(comF.map((m) => +m.f)), cvEf: media(top), comF: comF.length };
  }).sort((a, b) => { for (let i = 0; i < cols.length; i++) if (b.cont[i] !== a.cont[i]) return b.cont[i] - a.cont[i]; return 0; });
  const temF = linhas.some((l) => l.comF);
  const cor = (f) => f == null ? "" : f >= 90 ? "good-txt" : f < 75 ? "bad-txt" : "";
  const barra = (v) => v == null ? "—" : `${Math.round(v)}%`;
  return `<div class="card">
    <div class="card-h"><h3>Níveis de CV e força do grupo</h3><span class="hint">toque num clã para ver as vilas</span></div>
    <div class="table-wrap"><table class="ng">
      <thead><tr><th class="sticky-col">Clã</th>${cols.map((t) => `<th class="r">${th(t)}</th>`).join("")}<th class="r">≤${minCol - 1}</th>
        ${temF ? `<th class="r" title="Média de quanto heróis, laboratório, pets e equipamentos estão perto do máximo do CV de cada vila">Força média</th><th class="r" title="CV efetivo médio das ${size} vilas mais fortes">CV efetivo (top ${size})</th>` : ""}</tr></thead>
      <tbody>${linhas.map((l, i) => `<tr class="click ${l.c.tag === tagSel ? "me-row" : ""}" data-ng="${i}">
        <td class="sticky-col"><span style="display:inline-flex;gap:8px;align-items:center"><img src="${esc(l.c.badge || "")}" alt="" style="width:22px;height:22px" onerror="this.remove()"><span class="pname">${esc(l.c.name)}</span></span></td>
        ${l.cont.map((n) => `<td class="r">${n || `<span class="muted">-</span>`}</td>`).join("")}<td class="r">${l.abaixo || `<span class="muted">-</span>`}</td>
        ${temF ? `<td class="r ${cor(l.forca)}"><b>${barra(l.forca)}</b></td><td class="r">${l.cvEf == null ? "—" : n1(l.cvEf)}</td>` : ""}</tr>
        <tr class="ng-det" data-ngd="${i}" hidden><td colspan="${cols.length + (temF ? 4 : 2)}"><div class="ng-vilas">${l.ms.slice().sort((a, b) => (b.th - a.th) || ((b.f ?? 0) - (a.f ?? 0))).map((m) => `
          <a class="ng-v" href="#/jogador/${encodeURIComponent(m.tag)}"><span class="pname">${esc(m.name)}</span> ${th(m.th)}
            ${m.f != null ? `<b class="${cor(m.f)} num">${Math.round(m.f)}%</b><small class="muted">CV ef. ${n1(m.cv ?? m.th)}${m.d ? ` · heróis ${barra(m.d.herois)} · lab ${barra(m.d.lab)}` : ""}</small>` : `<small class="muted">força ainda não calculada</small>`}</a>`).join("")}</div></td></tr>`).join("")}</tbody>
    </table></div>
    <div class="muted" style="font-size:12px;margin-top:8px">${temF
      ? "Força = quanto heróis (45%), laboratório (35%), pets (10%) e equipamentos (10%) estão perto do máximo do CV da vila. CV efetivo = em que CV a vila estaria se estivesse no máximo (um CV19 com tudo de CV17 conta 17). Defesas não entram: o jogo não mostra."
      : "A força das vilas aparece aqui assim que o coletor terminar de ler os perfis dos clãs do grupo (alguns minutos)."}</div>
  </div>`;
}

const thMix = (ths) => {
  const m = new Map();
  for (const t of ths) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[0] - a[0]);
};

export async function cwl(view, { clanTag, clans }) {
  const tagSel = clanTag || clans[0]?.tag;
  const groups = await api.cwlGroups?.(tagSel).catch(() => []) || [];
  let si = 0;
  const draw = () => {
    const g = groups[si];
    const clan = clans.find((c) => c.tag === tagSel);
    const head = `<div class="topbar"><div><h1>Liga de Clãs</h1><div class="sub">CWL Intel · classificação, medalhas, chance de promoção e os adversários${clan ? ` · ${esc(clan.name)}` : ""}</div></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a class="btn sm primary" href="#/cwl-bonus">🏅 Calculadora de bônus</a>
      ${groups.length > 1 ? `<select class="select" id="season">${groups.map((x, i) => `<option value="${i}" ${i === si ? "selected" : ""}>${esc(x.season)}</option>`).join("")}</select>` : ""}</div></div>`;
    if (!g) {
      // Sem o grupo (8 clãs) guardado: mostra a Liga pelas nossas próprias guerras
      view.innerHTML = `<div class="stack">${head}<div id="ligaNossa">${spinnerTxt()}</div></div>`;
      ligaPelasGuerras(view.querySelector("#ligaNossa"), tagSel, () => `<div class="card">${empty("Nenhuma Liga registrada ainda", " Quando a próxima Liga começar (dia 1º de cada mês), o coletor guarda o grupo inteiro: os 8 clãs e todas as guerras.")}</div>`);
      return;
    }
    const lg = normLeague(g.league) || normLeague(clan?.war_league);
    const { table, wars, players, rounds } = groupStats(g.data, tagSel);
    const us = table.find((c) => c.tag === tagSel);
    const sim = us ? simulate(table, lg, tagSel) : null;
    const med = lg && MEDALS[lg];
    const [up, down] = promo(lg);
    const doneRounds = new Set(wars.filter((w) => w.state === "warEnded").map((w) => w.r)).size;
    const next = us?.remaining.find((r) => !r.live);
    const live = us?.remaining.find((r) => r.live);
    const bonusN = (() => { if (!lg) return null; const i = ORDER.indexOf(lg); const base = i < 6 ? 1 : i < 12 ? 2 : i < 15 ? 3 : 4; return base + (us?.wins || 0); })();

    const weak = (c) => {
      const out = [];
      const def = c.defN ? c.defStars / c.defN : null, off = c.atk ? c.atkStars / c.atk : null;
      if (def != null && def >= 2.4) out.push(`defesa fraca: sofre ${n2(def)}★ por ataque`);
      if (c.defN && c.defTriples / c.defN >= 0.6) out.push(`${pct((c.defTriples / c.defN) * 100)} das bases caem com 3★`);
      if (off != null && off < 2.1) out.push(`ataque fraco: ${n2(off)}★ por ataque`);
      if (c.slots && c.missed / c.slots >= 0.08) out.push(`deixa ataques sem usar (${c.missed})`);
      const low = c.ths.filter((t) => t <= Math.max(...c.ths) - 2).length;
      if (c.ths.length && low / c.ths.length >= 0.3) out.push("muitos CVs baixos na escalação");
      return out.length ? out : ["sem ponto fraco claro até agora"];
    };

    const roundsArr = Array.from({ length: rounds }, (_, i) => i + 1);
    const ps = players.slice().sort((a, b) => b.stars - a.stars || b.destr - a.destr);

    view.innerHTML = `
    <div class="stack">
      ${head}
      <div class="kpis">
        ${kpi("Posição", us ? `${us.pos}º` : "—", `${ptLeague(lg)} · ${doneRounds}/${rounds} rodadas`)}
        ${kpi("Estrelas", us ? n0(us.stars) : "—", us ? `${us.wins}V ${us.losses}D${us.ties ? ` ${us.ties}E` : ""} · +10★ por vitória` : "")}
        ${kpi("Medalhas (estimativa)", med && us ? n0(med[us.pos - 1]) : "—", med ? `por jogador com 8★+ · bônus de ${med[8]}` : "liga desconhecida")}
        ${kpi("Promoção", sim ? pct(sim.up) : "—", sim ? (up ? `sobem os ${up} primeiros` : "liga mais alta") : "")}
      </div>
      ${sim ? `<div class="card">
        <div class="card-h"><h3>Chances até o fim da Liga</h3><span class="hint">${sim.pending ? `${sim.pending} guerra(s) do grupo ainda a decidir · simulação` : "Liga encerrada"}</span></div>
        <div class="stackbar" style="height:28px">${sim.up ? `<i style="width:${sim.up}%;background:var(--menta-f, #3c9)" title="Promoção"></i>` : ""}<i style="width:${sim.stay}%;background:var(--ceu-f, #7ab)" title="Permanece"></i>${sim.down ? `<i style="width:${sim.down}%;background:var(--rosa-f, #d66)" title="Rebaixamento"></i>` : ""}</div>
        <div class="legend"><span><i style="background:var(--menta-f, #3c9)"></i>Promoção ${pct(sim.up)}</span><span><i style="background:var(--ceu-f, #7ab)"></i>Permanece ${pct(sim.stay)}</span>${down ? `<span><i style="background:var(--rosa-f, #d66)"></i>Rebaixamento ${pct(sim.down)}</span>` : ""}
          <span>Posição esperada: <b>${n1(sim.expPos)}º</b></span>${med ? `<span>Medalhas esperadas: <b>${n0(sim.dist.reduce((s, p, i) => s + (p / 100) * med[i], 0))}</b></span>` : ""}</div>
        ${bonusN != null ? `<div class="muted" style="font-size:12.5px;margin-top:8px">Bônus para distribuir: <b>${bonusN}</b> (garantidos da liga + 1 por guerra vencida) · <a href="#/cwl-bonus">quem merece (calculadora)</a></div>` : ""}
        <div class="muted" style="font-size:12px;margin-top:6px">A simulação repete as guerras que faltam milhares de vezes usando a média de estrelas de ataque e de defesa de cada clã até agora.</div>
      </div>` : ""}
      ${live || next ? `<div class="card"><div class="card-h"><h3>${live ? "Guerra de hoje" : "Próximo adversário"}</h3>${live ? `<a class="hint" href="#/plano-guerra">plano de guerra →</a>` : ""}</div>
        ${(() => { const o = table.find((c) => c.tag === (live || next).opp); return o ? `<div class="row" style="border:0"><img src="${esc(o.badge || "")}" alt="" style="width:44px;height:44px" onerror="this.remove()">
          <div class="grow"><div class="title">${esc(o.name)} · ${o.pos}º no grupo</div><div class="sub">${weak(o).map(esc).join(" · ")}</div></div></div>` : ""; })()}</div>` : ""}
      <div class="card">
        <div class="card-h"><h3>Classificação do grupo</h3><span class="hint">${up ? `${up} sobe(m)` : ""}${down ? ` · ${down} desce(m)` : ""}</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>#</th><th class="sticky-col">Clã</th><th class="r">★</th><th class="r">Destruição</th><th class="r">V-D</th><th class="r">★/ataque</th><th class="r">★ sofridas</th><th class="r">Triplas</th><th class="r">Perdidos</th></tr></thead>
          <tbody>${table.map((c) => `<tr class="${c.tag === tagSel ? "me-row" : ""}">
            <td class="${c.pos <= up ? "good-txt" : c.pos > table.length - down && table.length === 8 ? "bad-txt" : "muted"}"><b>${c.pos}</b></td>
            <td class="sticky-col"><span style="display:inline-flex;gap:8px;align-items:center"><img src="${esc(c.badge || "")}" alt="" style="width:22px;height:22px" onerror="this.remove()"><span class="pname">${esc(c.name)}</span></span></td>
            <td class="r"><b>${n0(c.stars)}</b></td><td class="r">${n0(c.destr)}%</td><td class="r">${c.wins}-${c.losses}</td>
            <td class="r">${c.atk ? n2(c.atkStars / c.atk) : "—"}</td><td class="r">${c.defN ? n2(c.defStars / c.defN) : "—"}</td>
            <td class="r">${c.atk ? pct((c.triples / c.atk) * 100) : "—"}</td><td class="r">${c.missed || 0}</td></tr>`).join("")}</tbody></table></div>
      </div>
      ${nivelGrupo(g.data, tagSel, Math.max(15, ...wars.map((w) => w.size || 0)))}
      <div class="card">
        <div class="card-h"><h3>Adversários: pontos fracos</h3><span class="hint">nos ${doneRounds || 0} dia(s) até agora</span></div>
        <div class="opp-grid">${table.filter((c) => c.tag !== tagSel).map((c) => `<div class="opp">
          <div style="display:flex;gap:10px;align-items:center"><img src="${esc(c.badge || "")}" alt="" style="width:34px;height:34px" onerror="this.remove()"><div><b>${esc(c.name)}</b><div class="muted" style="font-size:12px">${c.pos}º · ${n0(c.stars)}★</div></div></div>
          <div class="ths">${thMix(c.ths.length ? c.ths : (c.members || []).map((m) => m.th)).slice(0, 6).map(([t, n]) => `<span>${th(t)}×${n}</span>`).join("")}</div>
          <ul>${weak(c).map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>`).join("")}</div>
      </div>
      <div class="card">
        <div class="card-h"><h3>CWL Dash · nossos jogadores</h3><span class="hint">medalhas = posição atual × % pelas estrelas</span></div>
        ${ps.length ? `<div class="table-wrap"><table>
          <thead><tr><th class="sticky-col">Jogador</th>${roundsArr.map((r) => `<th class="r">D${r}</th>`).join("")}<th class="r">★</th><th class="r">Destr. média</th><th class="r">Defesa</th>${med && us ? `<th class="r">Medalhas</th>` : ""}</tr></thead>
          <tbody>${ps.map((p) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(p.tag)}"><td class="sticky-col"><span class="pname">${esc(p.name)}</span> ${th(p.th)}</td>
            ${roundsArr.map((r) => { const x = p.rounds[r]; return `<td class="r">${!x ? `<span class="muted">·</span>` : x.miss ? `<span class="bad-txt">✗</span>` : x.wait ? `<span class="muted">…</span>` : `<span title="${pct(x.p)}">${x.s}★</span>`}</td>`; }).join("")}
            <td class="r"><b>${p.stars}</b></td><td class="r">${p.atk ? pct(p.destr / p.atk) : "—"}</td><td class="r">${p.defN ? n2(p.defStars / p.defN) + "★" : "—"}</td>
            ${med && us ? `<td class="r">${n0(med[us.pos - 1] * share(p.stars))}</td>` : ""}</tr>`).join("")}</tbody></table></div>
          <div class="muted" style="font-size:12px;margin-top:10px">✗ = não atacou · … = guerra em andamento · Defesa = estrelas que o inimigo tirou, em média. Medalha cheia a partir de 8★; abaixo disso, 20% + 10% por estrela.</div>`
          : empty("Sem ataques nossos ainda")}
      </div>
      <div class="muted" style="font-size:12px">Atualizado ${date(g.updated_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}. Tabela de medalhas e promoções para grupos de 8 clãs.</div>
    </div>`;
    view.querySelector("#season")?.addEventListener("change", (e) => { si = +e.target.value; draw(); });
    view.querySelectorAll("[data-ng]").forEach((tr) => tr.addEventListener("click", () => { const d = view.querySelector(`[data-ngd="${tr.dataset.ng}"]`); d.hidden = !d.hidden; }));
    view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  };
  draw();
}

/** Tabela do grupo no estilo do jogo (posição, clã, estrelas, destruição), para mostrar enquanto a Liga está rolando. */
export function leagueTable(g, ourTag, clanLeague) {
  if (!g?.data?.clans?.length) return "";
  const lg = normLeague(g.league) || normLeague(clanLeague);
  const { table, wars, rounds } = groupStats(g.data, ourTag);
  const [up, down] = promo(lg);
  const started = wars.filter((w) => w.state !== "preparation");
  const round = started.length ? Math.max(...started.map((w) => w.r)) : 1;
  const over = wars.length && wars.every((w) => w.state === "warEnded");
  return `<div class="card liga-card">
    <div class="card-h"><h3>Liga de Clãs · ${esc(ptLeague(lg))}</h3><a class="hint" href="#/cwl">${over ? "Liga encerrada" : `rodada ${round}/${rounds}`} · detalhes →</a></div>
    <div class="liga-head"><span>Posição</span><span>Clã</span><span>Estrelas</span><span>Destruição</span></div>
    <div class="liga-rows">${table.map((c) => {
      const mov = c.pos <= up ? "up" : (table.length === 8 && c.pos > 8 - down ? "down" : "stay");
      return `<a class="liga-row ${mov} ${c.tag === ourTag ? "nos" : ""}" href="#/cwl">
        <span class="liga-pos"><i>${mov === "up" ? "▲" : mov === "down" ? "▼" : "–"}</i> ${c.pos}.</span>
        <span class="liga-nome">${c.badge ? `<img src="${esc(c.badge)}" alt="" onerror="this.remove()">` : ""}<b>${esc(c.name)}</b></span>
        <span class="liga-num">${n0(c.stars)} <em>★</em></span>
        <span class="liga-num">${n0(c.destr)}</span></a>`;
    }).join("")}</div>
    <div class="muted" style="font-size:12px;margin-top:8px">▲ sobe de liga · ▼ desce · cada vitória soma +10 estrelas. Atualiza a cada coleta.</div>
  </div>`;
}

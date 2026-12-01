// Calculadora de bônus da Liga (CWL): pontua cada jogador com pesos ajustáveis e sugere quem recebe as medalhas de bônus.
// Usa as guerras da Liga que o coletor já guarda (wars / war_members / war_attacks).
import { api } from "./api.js";
import { esc, n0, pct, th, empty, toast } from "./ui.js";
import { normLeague } from "./cwl.js";

const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

// Valor de cada pacote de bônus por liga e vagas garantidas (15v15 / 30v30). +1 vaga por guerra vencida.
const PER_BONUS = { "Bronze III": 42, "Bronze II": 45, "Bronze I": 48, "Silver III": 51, "Silver II": 54, "Silver I": 57, "Gold III": 60, "Gold II": 63,
  "Gold I": 66, "Crystal III": 69, "Crystal II": 72, "Crystal I": 75, "Master III": 78, "Master II": 81, "Master I": 84, "Champion III": 87, "Champion II": 90, "Champion I": 93 };
const baseSlots = (lg, size) => {
  if (!lg) return size >= 30 ? 4 : 2;
  const t = lg.split(" ")[0];
  const b = { Bronze: [1, 2], Silver: [1, 2], Gold: [2, 4], Crystal: [2, 4], Master: [3, 6], Champion: [4, 4] }[t] || [2, 4];
  return size >= 30 ? b[1] : b[0];
};
const PT = { Bronze: "Bronze", Silver: "Prata", Gold: "Ouro", Crystal: "Cristal", Master: "Mestre", Champion: "Campeão" };
const ptLeague = (lg) => (lg ? lg.replace(/^\w+/, (w) => PT[w] || w) : "liga desconhecida");

// Pesos: chave → [rótulo, explicação, mín, máx, passo]
const W = {
  aprov: ["Aproveitamento", "Pontos a cada 10% de aproveitamento (estrelas feitas ÷ estrelas possíveis). 100% vale 10 × o peso", 0, 30, 1],
  star: ["Estrelas conquistadas", "Pontos por estrela de batalha", 0, 20, 1],
  part: ["Participação", "Pontos por guerra em que atacou", 0, 30, 1],
  triple: ["Triplas", "Pontos por ataque de 3 estrelas", 0, 20, 1],
  up: ["Atacando para cima", "Pontos por nível de CV acima do seu", 0, 10, 1],
  destr: ["Destruição %", "Pontos por ataque com 100% (proporcional)", 0, 10, 1],
  miss: ["Ataque perdido", "Penalidade por ataque não usado", -30, 0, 1],
  zero: ["Guerra sem atacar", "Penalidade por guerra em que foi escalado e não fez nenhum ataque", -50, 0, 1],
  half: ["Só um dos dois ataques", "Penalidade por guerra normal em que usou só 1 dos 2 ataques (na Liga é 1 ataque só)", -30, 0, 1],
  late: ["Ataque atrasado", "Penalidade por ataque feito depois do limite de horas do início da batalha", -20, 0, 1],
  dive: ["Ataque de mergulho", "Penalidade por nível de CV abaixo do seu (CV17 atacando CV15). Desligado por padrão", -10, 0, 1],
  mirror: ["Ataque espelhado", "Atacou o mesmo número do mapa (a rota combinada)", 0, 10, 1],
  early: ["Ataque cedo", "Atacou nas primeiras 6 horas da batalha", 0, 10, 1],
};
const BASE = ["aprov", "star", "part", "triple", "up", "destr", "miss", "zero", "half", "late"];
const ADV = ["dive", "mirror", "early"];
const Z = { aprov: 0, part: 0, triple: 0, zero: 0, half: 0, late: 0 };
const PEN = { zero: -10, half: -5, late: -3 };
export const PRESETS = {
  aproveitamento: { nome: "Aproveitamento em primeiro lugar", sub: "Quem acerta mais pesa mais que quem foi em mais guerras", media: true,
    w: { aprov: 15, star: 4, part: 2, triple: 3, up: 4, destr: 2, miss: -15, dive: 0, mirror: 2, early: 1, ...PEN } },
  desempenho: { nome: "Desempenho em primeiro lugar", sub: "Estrelas e destruição acima de tudo", media: false, w: { ...Z, star: 10, up: 4, destr: 3, miss: -12, dive: 0, mirror: 2, early: 1, ...PEN } },
  meritocracia: { nome: "Meritocracia", sub: "Equilibra desempenho, estratégia e disciplina", media: false, w: { ...Z, aprov: 5, star: 8, part: 3, up: 5, destr: 2, miss: -15, dive: -3, mirror: 3, early: 2, ...PEN } },
  participacao: { nome: "Participação em primeiro lugar", sub: "Premia presença e contribuição em todas as rodadas", media: false, w: { ...Z, part: 10, star: 6, up: 2, destr: 1, miss: -20, dive: 0, mirror: 1, early: 3, ...PEN } },
};
const DEFAULT = { preset: "aproveitamento", w: { ...PRESETS.aproveitamento.w }, media: true, lateHours: 20, passoCv: 20, allAttacks: false, perfect: false, skipRecent: false, vagas: 5 };
const MODOS = { liga: "Liga", normal: "Guerras normais" };

/** Pontuação de cada jogador na temporada */
export function scoreSeason({ wars, members, attacks, opps = [] }, policy) {
  const w = policy.w;
  // força da vila (0-100) e CV efetivo, por guerra + jogador, quando o coletor já calculou
  const forcaDe = new Map();
  for (const m of [...members, ...opps]) if (m.forca != null) forcaDe.set(`${m.war_id}|${m.player_tag}`, m);
  const usaForca = policy.pesoForca !== false, usaCvEf = policy.cvEfetivo === true;
  const byWar = new Map(wars.map((x) => [x.id, x]));
  const players = new Map();
  const get = (m) => {
    if (!players.has(m.player_tag)) players.set(m.player_tag, { tag: m.player_tag, name: m.name, th: m.th_level, listed: 0, attacks: 0, missed: 0, stars: 0,
      destr: 0, up: 0, upN: 0, dive: 0, mirror: 0, early: 0, earlyKnown: 0, triples: 0, part: 0, possible: 0, zeroW: 0, halfW: 0, late: 0,
      starsW: 0, triplesW: 0, forcaSoma: 0, forcaN: 0, rounds: {} });
    const p = players.get(m.player_tag);
    p.name = m.name; p.th = Math.max(p.th || 0, m.th_level || 0);
    return p;
  };
  for (const m of members) {
    const war = byWar.get(m.war_id);
    if (!war || !["inWar", "warEnded"].includes(war.state)) continue;
    const p = get(m);
    p.listed++;
    const as = attacks.filter((a) => a.war_id === m.war_id && a.attacker_tag === m.player_tag);
    const per = war.war_type === "cwl" ? 1 : (war.attacks_per_member || 2);
    const rk = war.cwl_round ?? war.id;
    if (as.length) p.part++;
    if (war.state === "warEnded" && as.length < per) {
      p.missed += per - as.length;
      if (!as.length) { p.rounds[rk] = { miss: true }; p.zeroW++; } else if (per > 1) p.halfW++;
    }
    const limite = (+policy.lateHours || 20) * 36e5;
    for (const a of as) {
      p.attacks++; p.stars += a.stars || 0; p.destr += +a.destruction || 0;
      if (a.stars === 3) p.triples++;
      // tripla vale conforme a força da base atacada: base com força 70% → 70% dos pontos da tripla
      const alvo = forcaDe.get(`${a.war_id}|${a.defender_tag}`), eu = forcaDe.get(`${a.war_id}|${a.attacker_tag}`);
      // e conforme a diferença de CV: cada nível de CV acima vale +passo%, cada nível abaixo vale -passo%
      const passo = (policy.passoCv ?? 20) / 100;
      const difCv = (a.defender_th || 0) && (a.attacker_th || m.th_level) ? a.defender_th - (a.attacker_th || m.th_level) : 0;
      const fCv = a.stars === 3 && passo ? Math.max(0.2, Math.min(2, 1 + passo * difCv)) : 1;
      const fForca = usaForca && alvo && a.stars === 3 ? Math.max(0, Math.min(1, alvo.forca / 100)) : 1;
      const fator = fForca * fCv;
      p.starsW += (a.stars || 0) * fator; if (a.stars === 3) p.triplesW += fator;
      if (alvo) { p.forcaSoma += +alvo.forca; p.forcaN++; }
      const cvAlvo = usaCvEf && alvo?.cv_efetivo != null ? +alvo.cv_efetivo : (a.defender_th || 0);
      const cvEu = usaCvEf && eu?.cv_efetivo != null ? +eu.cv_efetivo : (a.attacker_th || m.th_level || 0);
      const diff = Math.round(cvAlvo - cvEu);
      if (diff > 0) { p.up += diff; p.upN++; } else if (diff < 0) p.dive += -diff;
      if (a.defender_pos && a.attacker_pos && a.defender_pos === a.attacker_pos) p.mirror++;
      if (a.seen_at && war.start_time) {
        const dt = new Date(a.seen_at) - new Date(war.start_time);
        p.earlyKnown++; if (dt <= 6 * 36e5) p.early++;
        if (dt > limite) p.late++;
      }
      p.rounds[rk] = { s: a.stars, p: +a.destruction };
    }
  }
  // "Contar pela média": totais viram média por guerra jogada × nº de guerras (não perde ponto por ter sido escalado menos)
  const nWars = wars.filter((x) => ["inWar", "warEnded"].includes(x.state)).length || 1;
  const list = [...players.values()].map((p) => {
    const f = policy.media && p.part ? nWars / p.part : 1;
    const aprov = p.attacks ? (p.stars / (p.attacks * 3)) * 100 : 0;
    const parts = [
      ["Aproveitamento", aprov / 10, w.aprov ?? 0], ["Estrelas", p.starsW * f, w.star], ["Participação", p.part, w.part ?? 0], ["Triplas", p.triplesW * f, w.triple ?? 0],
      ["CV acima", p.up * f, w.up], ["Destruição", (p.destr / 100) * f, w.destr],
      ["Perdidos", p.missed, w.miss], ["Guerra sem atacar", p.zeroW, w.zero ?? 0], ["Só 1 de 2 ataques", p.halfW, w.half ?? 0], ["Atrasado", p.late, w.late ?? 0], ["Mergulho", p.dive * f, w.dive], ["Espelho", p.mirror * f, w.mirror], ["Cedo", p.early * f, w.early],
    ].map(([l, q, k]) => ({ l, q, k, pts: q * k })).filter((x) => x.pts);
    p.aprov = p.attacks ? aprov : null;
    p.forcaAlvo = p.forcaN ? p.forcaSoma / p.forcaN : null;
    const score = Math.round(parts.reduce((s, x) => s + x.pts, 0));
    let out = null;
    if (!p.attacks) out = "não atacou";
    else if (policy.allAttacks && p.missed) out = "perdeu ataque";
    else if (policy.perfect && p.triples < p.attacks) out = "nem todos os ataques foram 3★";
    return { ...p, score, parts, out, avgDestr: p.attacks ? p.destr / p.attacks : null };
  });
  list.sort((a, b) => b.score - a.score || b.stars - a.stars || (b.avgDestr || 0) - (a.avgDestr || 0));
  return list;
}

const why = (p) => p.parts.map((x) => `${x.l}: ${Number.isInteger(x.q) ? x.q : x.q.toFixed(1)} × ${x.k > 0 ? "+" : ""}${x.k} = ${x.pts > 0 ? "+" : ""}${Math.round(x.pts)}`).join("\n") || "sem pontos";
const summary = (p) => `${p.stars}★ · ${p.aprov == null ? "—" : Math.round(p.aprov) + "%"} de aproveitamento · ${p.part} guerra${p.part === 1 ? "" : "s"} · ${p.upN} CV acima · ${p.mirror} espelho${p.mirror === 1 ? "" : "s"} · ${p.early} cedo · ${p.triples} tripla${p.triples === 1 ? "" : "s"} · ${p.missed} perdido${p.missed === 1 ? "" : "s"}${p.zeroW ? ` · ${p.zeroW} guerra${p.zeroW === 1 ? "" : "s"} sem atacar` : ""}${p.late ? ` · ${p.late} atrasado${p.late === 1 ? "" : "s"}` : ""}`;
const highlight = (p, list) => {
  if (p.stars === p.attacks * 3 && p.attacks >= 3) return `100% de aproveitamento: ${p.stars}★ em ${p.attacks} ataques`;
  if (p.mirror === Math.max(...list.map((x) => x.mirror))) return `Maior número de acertos no espelho (${p.mirror})`;
  if (p.up === Math.max(...list.map((x) => x.up))) return `Quem mais atacou para cima (${p.upN}×)`;
  if (p.aprov != null && p.aprov === Math.max(...list.map((x) => x.aprov ?? 0))) return `Melhor aproveitamento (${Math.round(p.aprov)}%)`;
  return `${p.stars} estrelas`;
};

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copiado! É só colar no chat do clã."); }
  catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); toast("Copiado!"); }
}

/** Política salva do clã para "liga" ou "normal" (mesma regra da página de Bônus) */
export const nomePolitica = (pol) => PRESETS[pol?.preset]?.nome || "personalizada";
export function politicaPara(saved, modo) {
  const src = saved?.policy || null;
  if (src?.liga || src?.normal) return fromSaved(src[modo], false);
  return modo === "liga" ? fromSaved(src, !!src) : fromSaved(null, false);
}

const st = { season: null, skip: new Set(), sort: "score", dir: -1, showAdv: false, modo: "liga", periodo: "mes" };

const PERIODOS = { mes: "Este mês", "mes-1": "Mês passado", 30: "Últimos 30 dias", 90: "Últimos 90 dias" };
const periodo = (k) => {
  const now = new Date();
  if (k === "mes") return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getTime() + 864e5) };
  if (k === "mes-1") return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) };
  return { from: new Date(now - (+k) * 864e5), to: new Date(now.getTime() + 864e5) };
};
// política antiga (só a da Liga, sem os pesos novos): mantém a pontuação que o clã já usava
const fromSaved = (pol, legacy) => pol ? { ...DEFAULT, ...(legacy ? { preset: "custom", media: false } : {}), ...pol,
  w: { ...DEFAULT.w, ...(legacy ? Z : {}), ...(pol.w || {}) } } : { ...DEFAULT, w: { ...DEFAULT.w } };

export async function cwlBonus(view, { clanTag, clans, me, params }) {
  // vindo de Ajustes (#/cwl-bonus/liga ou /normal): abre a aba certa e rola até as regras
  if (params?.[0]) { st.modo = params[0]; st.irRegras = true; }
  const tag = clanTag || clans[0]?.tag;
  const clan = clans.find((c) => c.tag === tag);
  const [seasons, saved, groups, mine, hist] = await Promise.all([api.cwlSeasons(tag), api.bonusPolicy?.(tag).catch(() => null),
    api.cwlGroups?.(tag).catch(() => []), me?.tag ? api.player(me.tag).catch(() => null) : null, api.historicoPontuacao?.(tag).catch(() => []) ?? []]);
  const canEdit = !!me?.admin || ["leader", "coLeader"].includes(mine?.role);
  if (!st.season || !seasons.includes(st.season)) st.season = seasons[0] || null;
  // uma política para a Liga e outra para as guerras normais
  const sp = saved?.policy || null;
  let loc = null; try { loc = JSON.parse(localStorage.getItem(`qg.bonuspol.${tag}`) || "null"); } catch { /* */ }
  const src = sp || loc;
  const politicas = src?.liga || src?.normal
    ? { liga: fromSaved(src.liga, false), normal: fromSaved(src.normal, false) }
    : { liga: fromSaved(src, !!src), normal: fromSaved(null, false) };
  const modo = st.modo;
  let policy = politicas[modo];
  const ehLiga = modo === "liga";

  const abas = `<div class="seg" role="tablist" style="margin:0">${Object.entries(MODOS).map(([k, l]) => `<button class="${k === modo ? "on" : ""}" data-modo="${k}" role="tab" aria-selected="${k === modo}">${l}</button>`).join("")}</div>`;
  const head = `<div class="topbar"><div><h1>${ehLiga ? "Bônus da Liga" : "Desempenho nas guerras"}</h1><div class="sub">${ehLiga ? "Medalhas de honra para os agraciados" : "Destaques das guerras normais"} · regras de pontuação do clã${clan ? ` · ${esc(clan.name)}` : ""}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${abas}
      ${ehLiga ? (seasons.length > 1 ? `<select class="select" id="ss">${seasons.map((s) => `<option ${s === st.season ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>` : "")
        : `<select class="select" id="pp">${Object.entries(PERIODOS).map(([k, l]) => `<option value="${k}" ${k === st.periodo ? "selected" : ""}>${l}</option>`).join("")}</select>`}
      ${ehLiga ? `<a class="btn sm" href="#/cwl">Liga de Clãs</a>${me?.admin ? `<a class="btn sm" href="#/bonus">Histórico de bônus</a>` : ""}` : ""}</div></div>`;
  const bindTopo = () => {
    view.querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => { st.modo = b.dataset.modo; st.skip.clear(); cwlBonus(view, { clanTag, clans, me }); }));
    view.querySelector("#pp")?.addEventListener("change", (e) => { st.periodo = e.target.value; st.skip.clear(); cwlBonus(view, { clanTag, clans, me }); });
  };
  if (ehLiga && !st.season) { view.innerHTML = `<div class="stack">${head}<div class="card">${empty("Nenhuma Liga registrada ainda", " As guerras da Liga aparecem aqui assim que o coletor guardar a primeira rodada.")}</div></div>`; bindTopo(); return; }

  let data;
  if (ehLiga) data = await api.cwlSeason(tag, st.season);
  else {
    const { from, to } = periodo(st.periodo);
    const ws = (await api.wars({ from, to, types: ["normal"], clan: tag })).filter((w) => ["inWar", "warEnded"].includes(w.state));
    const { members, attacks, opps } = ws.length ? await api.warAttacksMany(ws.map((w) => w.id)) : { members: [], attacks: [], opps: [] };
    data = { wars: ws, members, attacks, opps };
  }

  const bonuses = me?.admin ? await api.bonuses({ clan: tag }).catch(() => []) : [];
  const prevSeason = (() => { const [y, m] = st.season.split("-").map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
  const gotPrev = new Set(bonuses.filter((b) => b.status === "enviado" && b.season === prevSeason).map((b) => b.player_tag));
  const group = groups.find((g) => g.season === st.season);
  const lg = normLeague(group?.league) || normLeague(clan?.war_league);
  const size = Math.max(...data.wars.map((w) => w.team_size || 15), 15);
  const wins = data.wars.filter((w) => w.state === "warEnded" && w.result === "win").length;
  const losses = data.wars.filter((w) => w.state === "warEnded" && w.result === "lose").length;
  const live = data.wars.find((w) => w.state === "inWar");
  const slots = ehLiga ? baseSlots(lg, size) + wins : Math.max(1, +policy.vagas || 5);
  const per = PER_BONUS[lg] || null;
  const clanStars = data.wars.reduce((s, w) => s + (w.clan_stars || 0), 0);

  // chave do período no histórico: temporada da Liga ou mês das guerras normais
  const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const chave = ehLiga ? st.season : st.periodo === "mes" ? ym(new Date()) : st.periodo === "mes-1" ? ym(periodo("mes-1").from) : null;
  const histModo = (hist || []).filter((h) => h.modo === modo);
  const jaSalvo = histModo.find((h) => h.periodo === chave);

  const draw = () => {
    const list = scoreSeason(data, policy);
    const elig = list.filter((p) => !p.out && !st.skip.has(p.tag) && !(policy.skipRecent && gotPrev.has(p.tag)));
    const rec = elig.slice(0, slots);
    const recSet = new Set(rec.map((p) => p.tag));
    const sorted = list.slice().sort((a, b) => {
      const k = st.sort; const x = k === "name" ? a.name.localeCompare(b.name) : (a[k] ?? -1) - (b[k] ?? -1);
      return x * st.dir;
    });
    const presetKey = Object.entries(PRESETS).find(([, v]) => Object.keys(W).every((k) => (v.w[k] ?? 0) === (policy.w[k] ?? 0)) && !!v.media === !!policy.media)?.[0] || "custom";
    const melhorAprov = list.filter((p) => p.attacks).sort((a, b) => (b.aprov ?? 0) - (a.aprov ?? 0) || b.attacks - a.attacks)[0];
    const podium = [rec[1], rec[0], rec[2]].map((p, i) => p ? { p, place: [2, 1, 3][i] } : null).filter(Boolean);
    const slider = (k) => { const [l, d, mn, mx, sp] = W[k]; const v = policy.w[k]; return `<div class="wslider">
      <div class="ws-h"><b>${esc(l)}</b><span class="num ${v < 0 ? "bad-txt" : ""}">${v > 0 ? "+" : ""}${v}</span></div>
      <input type="range" min="${mn}" max="${mx}" step="${sp}" value="${v}" data-w="${k}" ${canEdit ? "" : "disabled"}><small>${esc(d)}</small></div>`; };
    const COLS = [["name", "Membro"], ["th", "CV"], ["listed", "Escalado"], ["score", "Pontuação"], ["aprov", "Aproveit."], ["stars", "Estrelas"], ["triples", "Triplas"], ["avgDestr", "Dest %"], ["upN", "CV acima"],
      ["mirror", "Espelho"], ["early", "Cedo"], ["missed", "Perdidos"], ["zeroW", "Sem atacar"], ["halfW", "Só 1 de 2"], ["late", "Atrasados"], ["attacks", "Ataques"]];

    view.innerHTML = `<div class="stack">
      ${head}
      ${ehLiga ? "" : `<div class="kpis">
        ${kpi("Guerras", n0(data.wars.length), `${wins}V · ${losses}D · ${PERIODOS[st.periodo].toLowerCase()}`)}
        ${kpi("Estrelas do clã", `${n0(clanStars)} ★`, `${n0(data.attacks.length)} ataques`)}
        ${kpi("Destaques", `${slots}`, "vagas definidas na política")}
        ${kpi("Melhor aproveitamento", melhorAprov ? `${Math.round(melhorAprov.aprov)}%` : "—", melhorAprov ? melhorAprov.name : "")}
      </div>`}
      <div class="kpis" ${ehLiga ? "" : 'style="display:none"'}>
        ${kpi("Total de bônus", per ? `${n0(per * slots)} medalhas` : `${slots} pacotes`, per ? `${slots} pacotes · ${per} medalhas cada` : "liga desconhecida")}
        ${kpi("Vagas de bônus", `${slots}`, `${baseSlots(lg, size)} da liga (${size}v${size}) + ${wins} vitória(s)`)}
        ${kpi("Progresso da Liga", `${wins}V · ${losses}D`, `${data.wars.length} de 7 rodadas${live ? ` · rodada ${live.cwl_round} em andamento` : ""}`)}
        ${kpi("Estrelas do clã", `${n0(clanStars)} ★`, `${ptLeague(lg)}`)}
      </div>
      <div class="card">
        <div class="card-h"><h3>Política de pontuação · ${esc(MODOS[modo])}</h3><span class="tier tA" style="padding:0 8px">${presetKey === "custom" ? "Personalizado" : esc(PRESETS[presetKey].nome)}</span></div>
        <div class="muted" style="font-size:12.5px;margin:-6px 0 10px">A ${ehLiga ? "Liga" : "guerra normal"} tem regras próprias: mudar aqui não altera ${ehLiga ? "as guerras normais" : "a Liga"}.</div>
        <div class="presets">${Object.entries(PRESETS).map(([k, v]) => `<button class="preset ${k === presetKey ? "on" : ""}" data-p="${k}" ${canEdit ? "" : "disabled"}><b>${esc(v.nome)}</b><small>${esc(v.sub)}</small></button>`).join("")}</div>
        <div class="wgrid">${BASE.map(slider).join("")}</div>
        <label class="wcheck" style="margin-top:10px"><span><b>Limite para "ataque atrasado"</b><small>Horas depois do início da batalha (a batalha dura 24 h). O horário vem da coleta, com margem de alguns minutos.</small></span><input class="input" type="number" min="1" max="23" value="${+policy.lateHours || 20}" data-late style="width:80px" ${canEdit ? "" : "disabled"}></label>
        <label class="wcheck" style="margin-top:10px"><input type="checkbox" data-f="pesoForca" ${policy.pesoForca !== false ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Tripla vale conforme a força da base</b><small>Força = quanto heróis, laboratório, pets e equipamentos da base atacada estão perto do máximo do CV dela (só o que a API do jogo mostra). Uma tripla numa base com força 70% vale 70% dos pontos (estrelas e tripla). Ataques sem tripla não mudam.</small></span></label>
        <label class="wcheck" style="margin-top:10px"><span><b>Tripla conforme o nível do CV</b><small>Quanto a tripla ganha ou perde por nível de CV de diferença. Com 20%: CV18 fechando um CV19 vale 120%, CV19 fechando um CV18 vale 80%, dois níveis abaixo 60%. Junta com a força: CV19 fechando um CV18 com força 70% vale 80% × 70% = 56%. Use 0 para desligar.</small></span><input class="input" type="number" min="0" max="50" step="5" value="${policy.passoCv ?? 20}" data-passo style="width:80px" ${canEdit ? "" : "disabled"}></label>
        <label class="wcheck" style="margin-top:10px"><input type="checkbox" data-f="cvEfetivo" ${policy.cvEfetivo === true ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>"CV acima" e "mergulho" pelo CV efetivo</b><small>Um CV19 com heróis e laboratório de CV17 conta como CV17. Atacar ele com um CV18 maxado é mergulho, não CV acima.</small></span></label>
        <label class="wcheck" style="margin-top:10px"><input type="checkbox" data-f="media" ${policy.media ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Contar pela média, não pelo total</b><small>Estrelas, triplas, destruição e CV acima viram média por guerra jogada × ${ehLiga ? "rodadas" : "guerras"}. Quem não foi escalado numa guerra não perde pontos por isso; só "Participação" conta presença.</small></span></label>
        ${ehLiga ? "" : `<label class="wcheck" style="margin-top:8px"><span><b>Quantos destaques</b><small>Jogadores no pódio e na lista de destaques</small></span><input class="input" type="number" min="1" max="30" value="${slots}" data-vagas style="width:80px" ${canEdit ? "" : "disabled"}></label>`}
        <button class="linkbtn" id="adv">${st.showAdv ? "▾" : "▸"} Pesos de estratégia avançada (espelho, ataque cedo e mergulho)</button>
        ${st.showAdv ? `<div class="wgrid">${ADV.map(slider).join("")}</div>
          <div class="muted" style="font-size:12px">"Cedo" usa a hora em que o coletor viu o ataque (a cada 20–60 min). Ataques antigos, de antes desta função, ficam sem essa informação.</div>` : ""}
        <div class="sec-h"><h4>Filtros de elegibilidade</h4></div>
        <div class="wgrid">
          <label class="wcheck"><input type="checkbox" data-f="allAttacks" ${policy.allAttacks ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Exigir todos os ataques</b><small>Exclui quem perdeu algum ataque</small></span></label>
          <label class="wcheck"><input type="checkbox" data-f="perfect" ${policy.perfect ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Apenas ataques perfeitos</b><small>Exclui quem não fez 3★ em todos os ataques</small></span></label>
          ${me?.admin && ehLiga ? `<label class="wcheck"><input type="checkbox" data-f="skipRecent" ${policy.skipRecent ? "checked" : ""}><span><b>Pular quem recebeu na Liga passada</b><small>${gotPrev.size} jogador(es) receberam em ${esc(prevSeason)}</small></span></label>` : ""}
        </div>
        ${canEdit ? `<div style="margin-top:12px"><button class="btn primary sm" id="savepol">Salvar política do clã</button></div>` : `<div class="muted" style="font-size:12px;margin-top:8px">Só líderes e colíderes mudam a política.</div>`}
      </div>

      <div class="card">
        <div class="card-h"><h3>${ehLiga ? "Medalhas de honra para os agraciados" : `Destaques · ${esc(PERIODOS[st.periodo])}`}</h3><span class="hint">${slots} vaga(s)</span></div>
        <div class="muted" style="font-size:13px;margin:-6px 0 12px">Modelo de pontuação do clã — não é oficial do jogo. Ajuste os pesos acima para combinar com as regras do clã.</div>
        ${rec.length ? `<div class="podium">${podium.map(({ p, place }) => `
          <div class="pod p${place}"><div class="pod-h">${place}º lugar</div>
            <div class="pod-b"><b class="pname">${esc(p.name)}</b><div class="muted" style="font-size:12px">${th(p.th)} <span class="num">${esc(p.tag)}</span></div>
              <div class="pod-hl">${esc(highlight(p, list))}</div>
              <div class="pod-s">${esc(summary(p))}</div>
              <div class="pod-score num">⭐ ${p.score}</div>
              <div style="display:flex;gap:6px;justify-content:center"><button class="btn sm ghost" data-why="${esc(p.tag)}">Por quê?</button>${canEdit ? `<button class="btn sm danger" data-skip="${esc(p.tag)}">Pular</button>` : ""}</div>
            </div></div>`).join("")}</div>
          ${rec.length > 3 ? `<div class="list" style="margin-top:12px">${rec.slice(3).map((p, i) => `<div class="row"><span class="prio-n num">${i + 4}º</span>
            <div class="grow"><div class="title">${esc(p.name)} ${th(p.th)}</div><div class="sub">${esc(summary(p))}</div></div>
            <b class="num">⭐ ${p.score}</b><button class="btn sm ghost" data-why="${esc(p.tag)}">Por quê?</button>${canEdit ? `<button class="btn sm danger" data-skip="${esc(p.tag)}">Pular</button>` : ""}</div>`).join("")}</div>` : ""}
          ${st.skip.size ? `<div class="muted" style="font-size:12.5px;margin-top:10px">Pulados: ${[...st.skip].map((t) => esc(list.find((p) => p.tag === t)?.name || t)).join(", ")} · <button class="linkbtn" id="unskip">desfazer</button></div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:16px">
            <button class="btn primary" id="copy">📋 Copiar para o chat do clã</button>
            ${canEdit ? (chave ? `<button class="btn" id="salvarHist">${jaSalvo ? "Atualizar no histórico" : "Salvar no histórico"}</button>` : `<span class="muted" style="font-size:12.5px;align-self:center">Para salvar no histórico, escolha "Este mês" ou "Mês passado".</span>`) : ""}
            ${me?.admin && ehLiga ? `<button class="btn" id="queue">Lançar na fila do Bônus</button>` : ""}</div>`
          : empty("Ninguém elegível", " Ninguém atacou ainda ou os filtros excluíram todo mundo.")}
        ${jaSalvo ? `<div class="muted" style="font-size:12px;text-align:center;margin-top:8px">Salvo no histórico em ${new Date(jaSalvo.salvo_em).toLocaleDateString("pt-BR")}${jaSalvo.salvo_por ? ` por ${esc(String(jaSalvo.salvo_por).split("@")[0])}` : ""}. Salvar de novo substitui pelos números de agora.</div>` : ""}
      </div>

      ${historicoHTML(histModo, ehLiga, canEdit)}

      <div class="card">
        <div class="card-h"><h3>Classificação completa</h3><span class="hint">toque no cabeçalho para ordenar</span></div>
        <div class="table-wrap"><table>
          <thead><tr>${COLS.map(([k, l]) => `<th class="sortable ${k === "name" ? "" : "r"} ${st.sort === k ? "sorted" : ""}" data-sort="${k}">${l}${st.sort === k ? (st.dir < 0 ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
          <tbody>${sorted.map((p) => `<tr class="${recSet.has(p.tag) ? "me-row" : ""}">
            <td class="sticky-col"><span class="pname">${esc(p.name)}</span>${recSet.has(p.tag) ? " 🏅" : ""}${p.out ? ` <span class="muted" style="font-size:11.5px">(${esc(p.out)})</span>` : ""}${st.skip.has(p.tag) ? ` <span class="muted" style="font-size:11.5px">(pulado)</span>` : ""}</td>
            <td class="r">${th(p.th)}</td><td class="r">${p.listed}</td>
            <td class="r"><b>${p.score}</b> <button class="linkbtn" data-why="${esc(p.tag)}">?</button></td>
            <td class="r">${p.aprov == null ? "—" : `${Math.round(p.aprov)}%`}</td><td class="r">${p.stars}★</td><td class="r">${p.triples}</td><td class="r">${pct(p.avgDestr, 1)}</td><td class="r">${p.upN ? `+${p.upN}` : "0"}</td>
            <td class="r">${p.mirror}</td><td class="r">${p.earlyKnown ? p.early : "—"}</td><td class="r ${p.missed ? "bad-txt" : ""}">${p.missed}</td><td class="r ${p.zeroW ? "bad-txt" : ""}">${p.zeroW}</td><td class="r ${p.halfW ? "bad-txt" : ""}">${ehLiga ? "—" : p.halfW}</td><td class="r ${p.late ? "bad-txt" : ""}">${p.earlyKnown ? p.late : "—"}</td><td class="r">${p.attacks}</td></tr>`).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:10px">Escalado = guerras em que foi escalado. Aproveitamento = estrelas feitas ÷ estrelas possíveis nos ataques feitos. CV acima = ataques em CV maior que o seu. Espelho = atacou o mesmo número do mapa. Cedo = atacou nas primeiras 6 horas.</div>
      </div>
    </div>`;

    bindTopo();
    view.querySelector("[data-passo]")?.addEventListener("change", (e) => { policy.passoCv = Math.max(0, Math.min(50, +e.target.value || 0)); draw(); });
    view.querySelector("[data-late]")?.addEventListener("change", (e) => { policy.lateHours = Math.max(1, Math.min(23, +e.target.value || 20)); draw(); });
    view.querySelector("[data-vagas]")?.addEventListener("change", (e) => { policy.vagas = Math.max(1, Math.min(30, +e.target.value || 5)); draw(); });
    view.querySelector("#ss")?.addEventListener("change", (e) => { st.season = e.target.value; st.skip.clear(); cwlBonus(view, { clanTag, clans, me }); });
    view.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { policy.w = { ...PRESETS[b.dataset.p].w }; policy.media = !!PRESETS[b.dataset.p].media; policy.preset = b.dataset.p; draw(); }));
    view.querySelectorAll("[data-w]").forEach((r) => {
      r.addEventListener("input", () => { r.closest(".wslider").querySelector(".num").textContent = `${+r.value > 0 ? "+" : ""}${r.value}`; });
      r.addEventListener("change", () => { policy.w[r.dataset.w] = +r.value; policy.preset = "custom"; draw(); });
    });
    view.querySelectorAll("[data-f]").forEach((c) => c.addEventListener("change", () => { policy[c.dataset.f] = c.checked; draw(); }));
    view.querySelector("#adv").addEventListener("click", () => { st.showAdv = !st.showAdv; draw(); });
    view.querySelectorAll("[data-why]").forEach((b) => b.addEventListener("click", () => { const p = list.find((x) => x.tag === b.dataset.why); alertBox(`${p.name} — ${p.score} pontos`, why(p)); }));
    view.querySelectorAll("[data-skip]").forEach((b) => b.addEventListener("click", () => { st.skip.add(b.dataset.skip); draw(); }));
    view.querySelector("#unskip")?.addEventListener("click", () => { st.skip.clear(); draw(); });
    view.querySelectorAll("th[data-sort]").forEach((el) => el.addEventListener("click", () => {
      const k = el.dataset.sort; st.dir = st.sort === k ? -st.dir : k === "name" ? 1 : -1; st.sort = k; draw();
    }));
    view.querySelector("#savepol")?.addEventListener("click", async () => {
      politicas[modo] = policy;
      try { localStorage.setItem(`qg.bonuspol.${tag}`, JSON.stringify(politicas)); } catch { /* */ }
      try { await api.saveBonusPolicy(tag, politicas); toast(`Política ${ehLiga ? "da Liga" : "das guerras normais"} salva para o clã`); } catch (e) { toast("Salvo só neste aparelho (" + e.message + ")"); }
    });
    view.querySelector("#copy")?.addEventListener("click", () => copy(
      (ehLiga ? `🏅 *Bônus da Liga ${st.season}* — ${clan?.name || ""}\n${per ? `${slots} pacotes de ${per} medalhas` : `${slots} vagas`}` : `⚔️ *Destaques das guerras · ${PERIODOS[st.periodo]}* — ${clan?.name || ""}\n${data.wars.length} guerras`) + ` · política: ${presetKey === "custom" ? "personalizada" : PRESETS[presetKey].nome}\n\n`
      + rec.map((p, i) => `${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${p.name} — ${p.score} pts (${p.stars}★, ${Math.round(p.aprov ?? 0)}% de aproveitamento, ${p.part} guerra${p.part === 1 ? "" : "s"})`).join("\n")
      + `\n\nParabéns, guerreiros! ⚔️🔥`));
    view.querySelector("#salvarHist")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const resultado = list.filter((p) => p.attacks || p.missed).map((p) => ({
        tag: p.tag, nome: p.name, cv: p.th, pos: (elig.findIndex((x) => x.tag === p.tag) + 1) || null, pontos: p.score,
        aprov: p.aprov == null ? null : Math.round(p.aprov * 10) / 10, estrelas: p.stars, triplas: p.triples, ataques: p.attacks,
        guerras: p.part, perdidos: p.missed, semAtacar: p.zeroW, soUm: p.halfW, atrasados: p.late, destaque: recSet.has(p.tag), fora: p.out || null }));
      try {
        const ws = data.wars.slice().sort((a, b) => (a.cwl_round ?? 0) - (b.cwl_round ?? 0) || String(a.start_time).localeCompare(String(b.start_time)));
        const fim = ws.filter((w) => w.state === "warEnded");
        const detalhe = {
          liga: ehLiga ? ptLeague(lg) : null,
          resumo: { guerras: ws.length, vitorias: fim.filter((w) => w.result === "win").length, derrotas: fim.filter((w) => w.result === "lose").length,
            empates: fim.filter((w) => w.result === "tie").length, estrelas: ws.reduce((a, w) => a + (w.clan_stars || 0), 0),
            estrelasContra: ws.reduce((a, w) => a + (w.opponent_stars || 0), 0),
            destruicao: ws.length ? ws.reduce((a, w) => a + (+w.clan_destruction || 0), 0) / ws.length : null,
            ataques: data.attacks.length, triplas: data.attacks.filter((a) => a.stars === 3).length,
            aprov: data.attacks.length ? (data.attacks.reduce((a, x) => a + (x.stars || 0), 0) / (data.attacks.length * 3)) * 100 : null,
            bonus: ehLiga ? { vagas: slots, medalhas: per } : null },
          guerras: ws.map((w) => ({ id: w.id, rodada: w.cwl_round ?? null, adversario: w.opponent_name, escudo: w.opponent_badge || null, data: w.start_time,
            estado: w.state, resultado: w.result, estrelas: w.clan_stars, estrelasContra: w.opponent_stars,
            destruicao: w.clan_destruction, destruicaoContra: w.opponent_destruction, tamanho: w.team_size })),
        };
        await api.salvarHistorico({ clan_tag: tag, modo, periodo: chave, politica: policy, resultado, guerras: data.wars.length, detalhe });
        toast(`Salvo no histórico (${ehLiga ? "Liga" : "guerras"} ${chave})`);
        cwlBonus(view, { clanTag, clans, me });
      } catch (err) { e.target.disabled = false; toast("Não salvou: " + err.message); }
    });
    view.querySelectorAll("[data-abrir]").forEach((b) => b.addEventListener("click", () => abrirPeriodo(histModo.find((h) => h.periodo === b.dataset.abrir), ehLiga)));
    view.querySelectorAll("[data-apagar]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Confirmar?"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Apagar"; }, 3500); return; }
      try { await api.apagarHistorico(tag, modo, b.dataset.apagar); toast("Apagado do histórico"); cwlBonus(view, { clanTag, clans, me }); }
      catch (err) { toast("Não apagou: " + err.message); }
    }));
    view.querySelector("#queue")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        for (const p of rec) await api.addBonus({ season: st.season, clan_tag: tag, player_tag: p.tag, player_name: p.name, medals: per || 0, status: "planejado", note: `Calculadora: ${p.score} pts` });
        toast(`${rec.length} jogador(es) na fila do Bônus`);
      } catch (err) { toast("Não deu: " + err.message); e.target.disabled = false; }
    });
  };
  draw();
  if (st.irRegras) { st.irRegras = false; setTimeout(() => view.querySelector(".presets")?.closest(".card")?.scrollIntoView({ block: "start", behavior: "smooth" }), 350); }
}

const nomePeriodo = (k, liga) => {
  const [y, m] = String(k).split("-").map(Number);
  if (!y || !m) return k;
  const t = new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const T = t[0].toUpperCase() + t.slice(1);
  return liga ? `Liga · ${T}` : `Guerras · ${T}`;
};

/** Histórico geral: cada jogador nos períodos salvos (posição e pontos) + resumo */
function historicoHTML(hist, liga, canEdit) {
  const titulo = liga ? "Histórico geral da Liga" : "Histórico geral das guerras normais";
  if (!hist.length) return `<div class="card"><div class="card-h"><h3>${titulo}</h3></div>
    ${empty("Nada salvo ainda", ` Depois de conferir a pontuação, toque em "Salvar no histórico" para guardar ${liga ? "esta temporada" : "este mês"}.`)}</div>`;
  const per = hist.slice(0, 8);
  const jog = new Map();
  for (const h of per) for (const r of h.resultado || []) {
    if (!jog.has(r.tag)) jog.set(r.tag, { tag: r.tag, nome: r.nome, cv: r.cv, cel: {}, pod: 0, dest: 0, aprovS: 0, aprovN: 0, pts: 0 });
    const j = jog.get(r.tag);
    j.cel[h.periodo] = r;
    if (r.pos && r.pos <= 3) j.pod++;
    if (r.destaque) j.dest++;
    if (r.aprov != null) { j.aprovS += r.aprov; j.aprovN++; }
    j.pts += r.pontos || 0;
  }
  const rows = [...jog.values()].sort((a, b) => b.dest - a.dest || b.pod - a.pod || (b.aprovN ? b.aprovS / b.aprovN : 0) - (a.aprovN ? a.aprovS / a.aprovN : 0));
  const cel = (r) => !r ? `<span class="muted">—</span>`
    : `<span class="hcel ${r.destaque ? "dest" : ""}">${r.pos ? (r.pos <= 3 ? ["🥇", "🥈", "🥉"][r.pos - 1] : `${r.pos}º`) : "·"}<small>${r.pontos} pts · ${r.aprov == null ? "—" : Math.round(r.aprov) + "%"}</small></span>`;
  return `<div class="card">
    <div class="card-h"><h3>${titulo}</h3><span class="hint">${hist.length} ${liga ? "temporada(s)" : "mês(es)"} salvo(s)</span></div>
    <div class="table-wrap"><table>
      <thead><tr><th class="sticky-col">Jogador</th><th class="r">Destaque</th><th class="r">Pódios</th><th class="r">Aproveit. médio</th>
        ${per.map((h) => `<th class="r"><button class="linkbtn" data-abrir="${esc(h.periodo)}">${esc(nomePeriodo(h.periodo, liga))}</button></th>`).join("")}</tr></thead>
      <tbody>${rows.map((j) => `<tr><td class="sticky-col"><span class="pname">${esc(j.nome)}</span> ${th(j.cv)}</td>
        <td class="r"><b>${j.dest}×</b></td><td class="r">${j.pod}</td><td class="r">${j.aprovN ? Math.round(j.aprovS / j.aprovN) + "%" : "—"}</td>
        ${per.map((h) => `<td class="r">${cel(j.cel[h.periodo])}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>
    <div class="list" style="margin-top:12px">${per.map((h) => `<div class="row"><div class="grow"><button class="linkbtn title" data-abrir="${esc(h.periodo)}" style="font-size:15px">${esc(nomePeriodo(h.periodo, liga))} ›</button>
      <div class="sub">${h.guerras ?? "?"} guerra(s) · regras: ${esc(PRESETS[h.politica?.preset]?.nome || "personalizada")}${h.politica?.media ? " · pela média" : ""} · salvo em ${new Date(h.salvo_em).toLocaleDateString("pt-BR")}${h.salvo_por ? ` por ${esc(String(h.salvo_por).split("@")[0])}` : ""}</div></div>
      ${canEdit ? `<button class="btn sm ghost danger" data-apagar="${esc(h.periodo)}">Apagar</button>` : ""}</div>`).join("")}</div>
    <div class="muted" style="font-size:12px;margin-top:8px">Toque num período para ver o resumo completo. Destaque = ficou entre as vagas premiadas. Cada célula mostra a posição, os pontos e o aproveitamento daquele período, com as regras que valiam quando foi salvo.</div>
  </div>`;
}

/** Resumo completo de um período salvo: placar geral, guerras e ranking pelas regras da época */
function abrirPeriodo(h, liga) {
  const d = h.detalhe || {}, r = d.resumo || {};
  const res = { win: ["Vitória", "win"], lose: ["Derrota", "lose"], tie: ["Empate", "tie"] };
  const rank = (h.resultado || []).slice().sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999) || b.pontos - a.pontos);
  document.querySelector(".qg-modal")?.remove();
  const el = document.createElement("div");
  el.className = "qg-modal";
  el.innerHTML = `<div class="card qg-modal-box hist-box" role="dialog" aria-label="${esc(nomePeriodo(h.periodo, liga))}">
    <div class="card-h"><h3>${esc(nomePeriodo(h.periodo, liga))}${d.liga ? ` · ${esc(d.liga)}` : ""}</h3><button class="icon-btn sm" aria-label="Fechar">✕</button></div>
    ${r.guerras != null ? `<div class="kpis">
      ${kpi("Resultado", `${r.vitorias ?? 0}V · ${r.derrotas ?? 0}D${r.empates ? ` · ${r.empates}E` : ""}`, `${r.guerras} guerra(s)`)}
      ${kpi("Estrelas", `${n0(r.estrelas)} ★`, `${n0(r.estrelasContra)} contra`)}
      ${kpi("Aproveitamento", r.aprov == null ? "—" : `${Math.round(r.aprov)}%`, `${n0(r.triplas)} triplas em ${n0(r.ataques)} ataques`)}
      ${kpi(r.bonus ? "Bônus" : "Destruição média", r.bonus ? `${r.bonus.vagas} vagas` : pct(r.destruicao, 1), r.bonus ? (r.bonus.medalhas ? `${r.bonus.medalhas} medalhas cada` : "") : "por guerra")}
    </div>` : ""}
    ${(d.guerras || []).length ? `<div class="sec-h"><h4>${liga ? "As guerras da Liga" : "Guerras do período"}</h4></div>
      <div class="hist-wars">${d.guerras.map((w) => { const [rt, rc] = res[w.resultado] || [w.estado === "inWar" ? "Em batalha" : "—", "live"]; return `
        <a class="hist-war ${rc}" href="#/guerra/${encodeURIComponent(w.id)}">
          <span class="hw-r">${w.rodada ? `Rodada ${w.rodada}` : new Date(w.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span>
          <b class="hw-n">vs ${esc(w.adversario || "?")}</b>
          <span class="hw-s num">${n0(w.estrelas)} × ${n0(w.estrelasContra)}</span>
          <span class="hw-d">${pct(w.destruicao, 1)} × ${pct(w.destruicaoContra, 1)}</span>
          <em class="hw-t">${rt}</em></a>`; }).join("")}</div>`
      : `<div class="muted" style="font-size:13px">As guerras deste período não foram guardadas (salvo antes desta função). Salve de novo para incluí-las.</div>`}
    <div class="sec-h"><h4>Ranking pelas regras: ${esc(PRESETS[h.politica?.preset]?.nome || "personalizadas")}${h.politica?.media ? " (pela média)" : ""}</h4></div>
    <div class="table-wrap"><table>
      <thead><tr><th class="r">#</th><th class="sticky-col">Jogador</th><th class="r">Pontos</th><th class="r">Aproveit.</th><th class="r">Estrelas</th><th class="r">Triplas</th><th class="r">Guerras</th><th class="r">Perdidos</th><th class="r">Sem atacar</th><th class="r">Atrasados</th></tr></thead>
      <tbody>${rank.map((p) => `<tr class="${p.destaque ? "me-row" : ""}">
        <td class="r">${p.pos ? (p.pos <= 3 ? `<span class="medal m${p.pos}">${p.pos}</span>` : p.pos) : `<span class="muted">—</span>`}</td>
        <td class="sticky-col"><span class="pname">${esc(p.nome)}</span> ${th(p.cv)}${p.destaque ? " 🏅" : ""}${p.fora ? ` <span class="muted" style="font-size:11.5px">(${esc(p.fora)})</span>` : ""}</td>
        <td class="r"><b>${p.pontos}</b></td><td class="r">${p.aprov == null ? "—" : Math.round(p.aprov) + "%"}</td><td class="r">${p.estrelas}★</td>
        <td class="r">${p.triplas}</td><td class="r">${p.guerras}</td><td class="r ${p.perdidos ? "bad-txt" : ""}">${p.perdidos}</td>
        <td class="r ${p.semAtacar ? "bad-txt" : ""}">${p.semAtacar ?? "—"}</td><td class="r ${p.atrasados ? "bad-txt" : ""}">${p.atrasados ?? "—"}</td></tr>`).join("")}</tbody>
    </table></div>
  </div>`;
  el.addEventListener("click", (e) => { if (e.target === el || e.target.closest(".icon-btn") || e.target.closest("a")) el.remove(); });
  document.addEventListener("keydown", function fechar(e) { if (e.key === "Escape") { el.remove(); document.removeEventListener("keydown", fechar); } });
  document.body.appendChild(el);
}

function alertBox(title, body) {
  document.querySelector(".qg-modal")?.remove();
  const el = document.createElement("div");
  el.className = "qg-modal";
  el.innerHTML = `<div class="card qg-modal-box"><div class="card-h"><h3>${esc(title)}</h3><button class="icon-btn sm" aria-label="Fechar">✕</button></div>
    <pre style="white-space:pre-wrap;margin:0;font:14px/1.6 var(--font)">${esc(body)}</pre></div>`;
  el.addEventListener("click", (e) => { if (e.target === el || e.target.closest(".icon-btn")) el.remove(); });
  document.body.appendChild(el);
}

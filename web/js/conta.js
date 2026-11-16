// Análise da conta (estilo ClashOS): saúde da conta, rush, prontidão para guerra, força, próximo salto,
// prioridade de melhorias, tempo para maximizar e melhorias restantes. Também: planejador de melhorias,
// equipamentos de herói (marcos e Minério Estelar), comparação de vilas e ranking de prontidão do clã.
// Tudo é calculado no navegador cruzando os níveis do jogador com o catálogo do jogo (data/catalogo.json).
import { api } from "./api.js";
import { esc, n0, pct, unitIcon, thImg, nome, empty, spinner, toast, date, ROLE_LABEL } from "./ui.js";
import { catalog, analyze as analyzeVillage } from "./village.js";

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------
export const CATS = [
  ["heroes", "Heróis", "Barbarian King"],
  ["equipment", "Equipamentos", "Giant Gauntlet"],
  ["troops", "Tropas", "Barbarian"],
  ["spells", "Feitiços", "Lightning Spell"],
  ["siege", "Máquinas de cerco", "Wall Wrecker"],
  ["pets", "Pets", "L.A.S.S.I"],
];
const CAT_LABEL = Object.fromEntries(CATS.map(([k, l]) => [k, l]));
const CAT_OF = { heroes: "heroes", "hero-equipment": "equipment", troops: "troops", spells: "spells", "siege-machines": "siege", pets: "pets" };
// peso de cada categoria na prontidão para guerra
const WEIGHT = { heroes: 35, equipment: 15, troops: 22, spells: 10, siege: 6, pets: 12 };
const TRACK = { heroes: "Construtores", equipment: "Ferreiro", troops: "Laboratório", spells: "Laboratório", siege: "Laboratório", pets: "Casa dos Pets",
  defenses: "Construtores", buildings: "Construtores" };
const RES_LABEL = { g: "Ouro", e: "Elixir", d: "Elixir Negro", b: "Ouro do construtor", x: "Elixir do construtor" };
const RES_COLOR = { g: "var(--sol-f, #e7b416)", e: "var(--rosa-f, #c86ad6)", d: "var(--grafite-f, #444)" };

// Unidades que mais pesam em guerra (recebem prioridade maior)
const KEY_UNITS = new Set(["Root Rider", "Dragon", "Electro Dragon", "Hog Rider", "Miner", "Balloon", "Yeti", "Lava Hound", "Druid",
  "Electro Titan", "Thrower", "Healer", "Bowler", "Headhunter", "Dragon Rider", "Witch", "Valkyrie", "Furnace", "Meteor Golem",
  "Rage Spell", "Freeze Spell", "Invisibility Spell", "Earthquake Spell", "Recall Spell", "Overgrowth Spell", "Revive Spell", "Healing Spell", "Totem Spell",
  "Log Launcher", "Flame Flinger", "Battle Blimp", "Siege Barracks", "Wall Wrecker", "Troop Launcher", "Sky Wagon",
  "Electro Owl", "Unicorn", "Frosty", "Spirit Fox", "Phoenix", "Angry Jelly", "Mighty Yak", "Sneezy",
  "Eagle Artillery", "Scattershot", "Inferno Tower", "Monolith", "X-Bow", "Spell Tower", "Firespitter", "Multi-Gear Tower", "Air Defense", "Super Wizard Tower", "Town Hall"]);
const HERO_W = { "Grand Warden": 3.4, "Archer Queen": 3.3, "Royal Champion": 3.1, "Barbarian King": 3, "Minion Prince": 2.8, "Dragon Duke": 2.8 };

// Sugestão inicial de força dos equipamentos (os líderes podem discordar — é só para ordenar o Minério Estelar)
export const EQUIP_TIER = {
  S: ["Giant Gauntlet", "Spiky Ball", "Fireball", "Magic Mirror", "Action Figure", "Rocket Spear", "Electro Boots", "Dark Crown",
    "Earthquake Boots", "Healing Tome", "Eternal Tome"],
  A: ["Snake Bracelet", "Frozen Arrow", "Lavaloon Puppet", "Heroic Torch", "Frost Flake", "Meteor Staff", "Stick Horse", "Revenge Deck",
    "Rocket Backpack", "Monolith Arrow", "Portal Pendant", "Rage Gem", "Royal Gem", "Seeking Shield", "Haste Vial", "Invisibility Vial",
    "Vampstache", "Giant Arrow", "Healer Puppet", "Henchmen Puppet", "Metal Pants", "Fire Heart", "Flame Blower"],
};
export const tierOf = (n) => (EQUIP_TIER.S.includes(n) ? "S" : EQUIP_TIER.A.includes(n) ? "A" : "B");
const TIER_W = { S: 1.8, A: 1.3, B: 1 };

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

/** Duração longa: "2 anos e 3 meses", "4 meses e 12 dias", "6d 4h". */
export function longDur(sec) {
  if (sec == null || Number.isNaN(+sec)) return "—";
  sec = Math.max(0, Math.round(sec));
  const d = Math.floor(sec / 86400);
  if (d >= 365) { const y = Math.floor(d / 365), m = Math.floor((d % 365) / 30); return `${y} ano${y > 1 ? "s" : ""}${m ? ` e ${m} ${m > 1 ? "meses" : "mês"}` : ""}`; }
  if (d >= 30) { const m = Math.floor(d / 30), r = d % 30; return `${m} ${m > 1 ? "meses" : "mês"}${r ? ` e ${r} dia${r > 1 ? "s" : ""}` : ""}`; }
  const h = Math.floor((sec % 86400) / 3600), mi = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${mi}min`;
  return sec ? `${mi || 1}min` : "pronto";
}
export const bigNum = (v) => {
  v = +v || 0;
  if (v >= 1e9) return `${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (v >= 1e4) return `${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return n0(v);
};
export const normTag = (t) => {
  const s = String(t || "").trim().toUpperCase().replace(/O/g, "0").replace(/[^0-9A-Z]/g, "");
  return s ? `#${s}` : "";
};

let IDX = null;
function index(cat) {
  if (IDX) return IDX;
  IDX = new Map();
  for (const [id, e] of Object.entries(cat)) if (e.b === "home" && CAT_OF[e.c]) IDX.set(e.n, { ...e, id });
  return IDX;
}
const HERO_BY_SLUG = (cat) => Object.fromEntries(Object.values(cat).filter((e) => e.c === "heroes" && e.b === "home").map((e) => [e.s, e.n]));

/** Maior nível liberado para o CV. */
export function capFor(e, th) {
  let m = 0;
  for (const [lv, req] of e.lv) if (req == null || req <= th) m = Math.max(m, lv);
  return m;
}
/** Tempo, custo (por recurso), minérios e nº de níveis entre dois níveis. */
export function between(e, from, to) {
  const out = { time: 0, cost: {}, ore: [0, 0, 0], levels: 0 };
  for (const l of e.lv) {
    if (l[0] <= from || l[0] > to) continue;
    out.levels++;
    if (l[2] == null && l[1] === 19) out.semDado = true; // nível novo do CV19: tempo e custo ainda não publicados
    out.time += l[2] || 0;
    if (e.c === "hero-equipment") { out.ore[0] += l[3] || 0; out.ore[1] += l[4] || 0; out.ore[2] += l[5] || 0; }
    else if (l[4]) out.cost[l[4]] = (out.cost[l[4]] || 0) + (l[3] || 0);
  }
  return out;
}
const durU = (u) => `${longDur(u.time)}${u.semDado ? ` <span class="muted" title="Os níveis novos do CV19 ainda não têm tempo e custo oficiais">+ CV19 a confirmar</span>` : ""}`;
const addCost = (a, b) => { for (const [k, v] of Object.entries(b || {})) a[k] = (a[k] || 0) + v; return a; };

function unitRow(e, level, th) {
  const cap = Math.max(capFor(e, th), level);
  const prev = th > 1 ? Math.min(capFor(e, th - 1), cap) : 0;
  const top = e.lv[e.lv.length - 1][0];
  const r = between(e, level, cap);
  return { name: e.n, e, cat: CAT_OF[e.c], level, cap, prev, top, rush: Math.max(0, prev - level), ...r };
}

// ---------------------------------------------------------------------------
// Motor de análise
// ---------------------------------------------------------------------------
/**
 * Analisa a conta a partir da linha de "players" (dados da API) e, se houver, da exportação da vila (construções).
 * Retorna categorias, índices (prontidão, rush, força, saúde), prioridade, tempos e recursos restantes.
 */
export function analyzeAccount(p, cat, vex = null) {
  const idx = index(cat);
  const th = p.th_level || 1;
  const seen = new Set();
  const units = [];
  const equipped = new Set((p.heroes || []).flatMap((h) => h.eq || []));
  for (const list of [p.heroes, p.troops, p.spells, p.equipment]) for (const u of list || []) {
    const e = idx.get(u.name);
    if (!e || seen.has(e.n)) continue;
    seen.add(e.n);
    const row = unitRow(e, u.level || 0, th);
    if (row.cat === "equipment") { row.equipped = equipped.has(e.n); row.tier = tierOf(e.n); row.rarity = e.ra; }
    units.push(row);
  }
  // o que já dá para ter neste CV e ainda não foi desbloqueado (equipamentos ficam de fora: dependem de evento/loja)
  for (const e of idx.values()) {
    if (seen.has(e.n) || e.c === "hero-equipment") continue;
    if (capFor(e, th) > 0) units.push({ ...unitRow(e, 0, th), locked: true });
  }

  const cats = {};
  for (const [k] of CATS) {
    const list = units.filter((u) => u.cat === k);
    const capSum = sum(list, (u) => u.cap), lvSum = sum(list, (u) => Math.min(u.level, u.cap));
    const prevSum = sum(list, (u) => u.prev), prevHave = sum(list, (u) => Math.min(u.level, u.prev));
    cats[k] = {
      key: k, label: CAT_LABEL[k], list, count: list.length, maxed: list.filter((u) => u.level >= u.cap).length,
      pct: capSum ? (lvSum / capSum) * 100 : null, rush: prevSum ? ((prevSum - prevHave) / prevSum) * 100 : 0,
      levels: capSum - lvSum, levelsTop: sum(list, (u) => Math.max(0, u.top - u.level, u.cap - u.level)), time: sum(list, (u) => u.time),
      cost: list.reduce((a, u) => addCost(a, u.cost), {}), ore: [0, 1, 2].map((i) => sum(list, (u) => u.ore[i])),
      rushed: list.filter((u) => u.rush > 0).sort((a, b) => b.rush / (b.prev || 1) - a.rush / (a.prev || 1)),
    };
  }

  // ---- construções (só com a exportação da vila) ----
  let village = null;
  if (vex?.data) {
    try {
      const va = analyzeVillage(vex.data, cat, new Date(vex.exported_at).getTime());
      const grp = (g) => (g.group === "Defesas" || g.group === "Armadilhas" ? "defenses" : "buildings");
      const bRows = va.home.map((g) => {
        const prev = th > 1 ? Math.min(capFor(g.e, th - 1), g.max) : 0;
        const rushLv = g.levels.reduce((a, [l, c]) => a + Math.max(0, prev - l) * c, 0);
        const lowest = Math.min(...g.levels.map(([l]) => l));
        const cost = g.levels.reduce((a, [l, c]) => { const b = between(g.e, l, g.max); for (const k in b.cost) b.cost[k] *= c; return addCost(a, b.cost); }, {});
        return { name: g.e.n, e: g.e, cat: grp(g), level: lowest, cap: g.max, prev, top: g.e.lv[g.e.lv.length - 1][0], count: g.count,
          rush: rushLv, time: g.remaining, cost, levels: g.levels.reduce((a, [l, c]) => a + Math.max(0, g.max - l) * c, 0),
          prevNeed: prev * g.count, pctDone: g.pct };
      });
      const mk = (k, label) => {
        const list = bRows.filter((u) => u.cat === k);
        const need = sum(list, (u) => u.cap * u.count);
        const done = sum(list, (u) => u.cap * u.count - u.levels);
        const prevNeed = sum(list, (u) => u.prevNeed);
        return { key: k, label, list, count: list.length, maxed: list.filter((u) => u.levels === 0).length,
          pct: need ? (done / need) * 100 : null, rush: prevNeed ? (sum(list, (u) => u.rush) / prevNeed) * 100 : 0,
          levels: sum(list, (u) => u.levels), time: sum(list, (u) => u.time), cost: list.reduce((a, u) => addCost(a, u.cost), {}),
          rushed: list.filter((u) => u.rush > 0).sort((a, b) => b.rush - a.rush) };
      };
      village = { va, defenses: mk("defenses", "Defesas e armadilhas"), buildings: mk("buildings", "Outras construções"),
        walls: va.walls, sameTh: va.th === th, exportedAt: vex.exported_at };
    } catch (e) { console.warn("vila", e); }
  }

  // ---- índices ----
  const withData = CATS.map(([k]) => k).filter((k) => cats[k].pct != null);
  const wsum = sum(withData, (k) => WEIGHT[k]);
  const weighted = wsum ? sum(withData, (k) => WEIGHT[k] * cats[k].pct) / wsum : 0;
  const offRushNeed = sum(units, (u) => u.prev), offRushHave = sum(units, (u) => Math.min(u.level, u.prev));
  let rushIdx = offRushNeed ? ((offRushNeed - offRushHave) / offRushNeed) * 100 : 0;
  if (village?.sameTh) {
    const bNeed = village.defenses.list.concat(village.buildings.list);
    const need = sum(bNeed, (u) => u.prevNeed), miss = sum(bNeed, (u) => u.rush);
    if (need) rushIdx = ((offRushNeed - offRushHave) + miss) / (offRushNeed + need) * 100;
  }
  const readiness = clamp(weighted - cats.heroes.rush * 0.5);
  const maxTh = cat["1000001"]?.lv?.at(-1)?.[0] || 18;
  const absHave = sum(units, (u) => Math.min(u.level, u.top) * (u.cat === "heroes" ? 3 : 1));
  const absTop = sum(units.filter((u) => !(u.cat === "equipment" && u.level === 0)), (u) => u.top * (u.cat === "heroes" ? 3 : 1));
  const strength = clamp(100 * (0.45 * (th / maxTh) + 0.55 * (absTop ? absHave / absTop : 0)));
  const healthAll = (() => {
    const list = [...withData.map((k) => cats[k].pct)];
    if (village?.sameTh) { if (village.defenses.pct != null) list.push(village.defenses.pct); if (village.buildings.pct != null) list.push(village.buildings.pct); }
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  })();

  // ---- prioridade ----
  const prioScore = (u) => {
    if (u.level >= u.cap) return 0;
    let w = 1;
    if (u.cat === "heroes") w = HERO_W[u.name] || 2.8;
    else if (u.cat === "equipment") w = (u.equipped ? 1.6 : 0.8) * TIER_W[u.tier || "B"] * (u.rarity === "Epic" ? 1.1 : 1);
    else if (u.cat === "pets") w = KEY_UNITS.has(u.name) ? 1.4 : 1;
    else if (u.cat === "siege") w = KEY_UNITS.has(u.name) ? 1.2 : 0.8;
    else if (u.cat === "defenses") w = KEY_UNITS.has(u.name) ? 1.5 : 1;
    else if (u.cat === "buildings") w = /Laboratory|Clan Castle|Army Camp|Blacksmith|Hero Hall|Pet House|Spell Factory|Barracks|Workshop/.test(u.name) ? 1.4 : 0.6;
    else w = KEY_UNITS.has(u.name) ? 1.6 : 1;
    const gap = (u.cap - u.level) / u.cap;
    const rushBoost = u.prev && u.level < u.prev ? 1.5 + (u.prev - u.level) / u.prev : 1;
    return w * (0.35 + gap) * rushBoost * (u.locked ? (u.cat === "heroes" ? 0.6 : 0.3) : 1);
  };
  const reason = (u) => {
    if (u.locked) return "ainda não desbloqueado";
    if (u.prev && u.level < u.prev) return `rushado: abaixo do máximo do CV${th - 1}`;
    if (u.cat === "heroes") return "herói pesa mais em guerra";
    if (u.cat === "equipment") return u.equipped ? `equipado · tier ${u.tier}` : `tier ${u.tier}`;
    if (KEY_UNITS.has(u.name)) return "chave para ataques de guerra";
    return "evolução pendente";
  };
  const pool = [...units];
  if (village?.sameTh) pool.push(...village.defenses.list, ...village.buildings.list);
  const priority = pool.filter((u) => u.level < u.cap || (u.levels && u.levels > 0))
    .map((u) => ({ ...u, score: prioScore(u), why: reason(u), track: TRACK[u.cat] }))
    .filter((u) => u.score > 0)
    .sort((a, b) => b.score - a.score);

  // ---- próximo salto de poder: melhor relação peso / tempo até o próximo marco ----
  const nextMark = (u) => {
    if (u.cat === "equipment") { const bp = u.e.lv.find((l) => l[0] > u.level && l[0] <= u.cap && (l[4] || 0) > 0); return bp ? bp[0] : u.level + 1; }
    return Math.min(u.level + 1, u.cap);
  };
  const spike = priority.filter((u) => !u.locked).slice(0, 10).map((u) => {
    const to = u.count ? u.cap : nextMark(u);
    const b = u.count ? { time: u.time, ore: [0, 0, 0] } : between(u.e, u.level, to);
    return { ...u, to, stepTime: b.time, stepOre: b.ore, ratio: u.score / Math.max(3600, b.time || (u.cat === "equipment" ? 86400 : 3600)) };
  }).sort((a, b) => b.ratio - a.ratio)[0] || null;

  // ---- tempo para maximizar (até o máximo do CV atual) ----
  const heroesT = cats.heroes.list.map((u) => u.time);
  let builders = 5;
  let buildersTime;
  if (village?.sameTh) { builders = village.va.huts || 5; buildersTime = Math.max(village.va.remaining.builders / builders, ...heroesT, 0); }
  else buildersTime = Math.max(sum(heroesT) / Math.min(builders, Math.max(1, heroesT.filter(Boolean).length)), ...heroesT, 0);
  const labTime = cats.troops.time + cats.spells.time + cats.siege.time;
  const petsTime = cats.pets.time;
  const pure = Math.max(buildersTime, labTime, petsTime);
  const toMax = {
    pure, tracks: [["Construtores", buildersTime, village?.sameTh ? `${builders} construtores, com as construções da vila` : "só heróis (importe a vila para incluir construções)"],
      ["Laboratório", labTime, "tropas, feitiços e máquinas de cerco"], ["Casa dos Pets", petsTime, "pets"]],
    f2p: pure * 1.15, gold: pure * 0.8 * 1.1, gems: pure * 0.5,
  };

  const resources = addCost(addCost({}, Object.values(cats).reduce((a, c) => addCost(a, c.cost), {})),
    village?.sameTh ? addCost(addCost({}, village.defenses.cost), village.buildings.cost) : {});
  const ore = cats.equipment.ore;

  return { th, maxTh, units, cats, village, readiness, rush: rushIdx, strength, health: healthAll, priority, spike, toMax, resources, ore,
    remaining: { levels: sum(Object.values(cats), (c) => c.levels) + (village?.sameTh ? village.defenses.levels + village.buildings.levels : 0),
      levelsTop: sum(Object.values(cats), (c) => c.levelsTop || 0) } };
}

export const readinessLabel = (v) => (v >= 95 ? ["Pronto para guerra", "good-txt"] : v >= 85 ? ["Quase pronto", ""] : v >= 70 ? ["Em evolução", ""] : ["Despreparado", "bad-txt"]);
export const rushLabel = (v) => (v < 2 ? ["Sem rush", "good-txt"] : v < 10 ? ["Levemente rushado", ""] : v < 25 ? ["Rushado", "bad-txt"] : ["Muito rushado", "bad-txt"]);

// ---------------------------------------------------------------------------
// Carregamento de um jogador (do clã ou de uma busca de tag)
// ---------------------------------------------------------------------------
export async function loadPlayer(tag) {
  const p = await api.player(tag).catch(() => null);
  if (p) return { p, external: false };
  const l = await api.tagLookup?.(tag).catch(() => null);
  if (l?.data) return { p: l.data, external: true, lookup: l };
  return { p: null, lookup: l };
}

function searchBox(value = "") {
  return `<form class="filters" id="tagform" style="margin:0">
    <input class="input" id="tagq" placeholder="#TAG do jogador" value="${esc(value)}" style="max-width:240px" autocomplete="off" spellcheck="false">
    <button class="btn primary">Analisar</button></form>`;
}
function bindSearch(view, base = "#/analise/") {
  view.querySelector("#tagform")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const t = normTag(view.querySelector("#tagq").value);
    if (t.length < 4) { toast("Digite a tag (ex.: #2PP0JCQ8L)"); return; }
    location.hash = base + encodeURIComponent(t);
  });
}

// ---------------------------------------------------------------------------
// Tela: ranking de prontidão do clã + busca por tag
// ---------------------------------------------------------------------------
export async function analiseIndex(view, { clanTag, me }) {
  const [list, cat] = await Promise.all([api.players({ clan: clanTag }), catalog()]);
  const rows = list.map((p) => ({ p, a: analyzeAccount(p, cat) }));
  let sort = "readiness";
  const draw = () => {
    const s = rows.slice().sort((x, y) => sort === "rush" ? y.a.rush - x.a.rush : sort === "time" ? y.a.toMax.pure - x.a.toMax.pure
      : sort === "th" ? y.p.th_level - x.p.th_level || y.a.readiness - x.a.readiness : y.a[sort] - x.a[sort]);
    const avg = (f) => (rows.length ? rows.reduce((a, r) => a + f(r), 0) / rows.length : null);
    view.innerHTML = `
    <div class="stack">
      <div class="topbar"><div><h1>Análise da conta</h1><div class="sub">Saúde, rush, prontidão para guerra e tempo para maximizar de cada vila</div></div>
        ${searchBox(me?.tag ? "" : "")}</div>
      ${me?.tag ? `<a class="card vlink" href="#/analise/${encodeURIComponent(me.tag)}"><div><b>Minha conta</b><div class="muted" style="font-size:13px">Abrir a análise completa da sua vila</div></div><span>→</span></a>` : ""}
      <div class="kpis">
        ${kpi("Prontidão média", pct(avg((r) => r.a.readiness)), "peso maior para heróis")}
        ${kpi("Rush médio", pct(avg((r) => r.a.rush), 1), "abaixo do máx. do CV anterior")}
        ${kpi("Prontos p/ guerra", n0(rows.filter((r) => r.a.readiness >= 95).length), `de ${rows.length} jogadores`)}
        ${kpi("Rushados", n0(rows.filter((r) => r.a.rush >= 10).length), "índice de rush ≥ 10%")}
      </div>
      <div class="card">
        <div class="card-h"><h3>Prontidão do clã</h3>
          <div class="seg" id="srt">${[["readiness", "Prontidão"], ["rush", "Rush"], ["strength", "Força"], ["time", "Tempo p/ max"], ["th", "CV"]]
            .map(([k, l]) => `<button data-s="${k}" class="${k === sort ? "on" : ""}">${l}</button>`).join("")}</div></div>
        ${s.length ? `<div class="table-wrap"><table>
          <thead><tr><th class="sticky-col">Jogador</th><th class="r">Prontidão</th><th class="r">Rush</th><th class="r">Força</th><th class="r">Heróis</th><th class="r">Lab</th><th class="r">Tempo p/ max</th><th>Próximo salto</th></tr></thead>
          <tbody>${s.map(({ p, a }) => {
            const [rl, rc] = rushLabel(a.rush);
            return `<tr class="click" data-href="#/analise/${encodeURIComponent(p.tag)}">
              <td class="sticky-col"><span class="pname">${esc(p.name)}</span> <span class="th">CV${p.th_level}</span></td>
              <td class="r"><b class="${readinessLabel(a.readiness)[1]}">${pct(a.readiness)}</b></td>
              <td class="r"><span class="${rc}" title="${rl}">${pct(a.rush, 1)}</span></td>
              <td class="r">${pct(a.strength)}</td><td class="r">${pct(a.cats.heroes.pct)}</td>
              <td class="r">${pct(labPct(a))}</td><td class="r">${longDur(a.toMax.pure)}</td>
              <td>${a.spike ? `<span style="display:inline-flex;gap:6px;align-items:center">${unitIcon(a.spike.name, 22)}<span style="font-size:12.5px">${esc(nome(a.spike.name))} → ${a.spike.to}</span></span>` : `<span class="good-txt">no máximo</span>`}</td></tr>`;
          }).join("")}</tbody></table></div>
          <div class="muted" style="font-size:12px;margin-top:10px">Prontidão: % dos níveis máximos do CV atual, com peso maior para heróis e equipamentos. Rush: quanto falta para o máximo do CV anterior. Sem a exportação da vila, construções e defesas não entram.</div>`
          : empty("Nenhum jogador ainda")}
      </div>
    </div>`;
    bindSearch(view);
    view.querySelectorAll("#srt button").forEach((b) => b.addEventListener("click", () => { sort = b.dataset.s; draw(); }));
    view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
  };
  draw();
}
const labPct = (a) => {
  const l = [...a.cats.troops.list, ...a.cats.spells.list, ...a.cats.siege.list];
  const c = sum(l, (u) => u.cap);
  return c ? (sum(l, (u) => Math.min(u.level, u.cap)) / c) * 100 : null;
};

// ---------------------------------------------------------------------------
// Tela: análise completa de um jogador
// ---------------------------------------------------------------------------
function header(p, extra = "") {
  return `<div class="hero" style="flex-wrap:wrap">
    ${thImg(p.th_level, 70)}
    <div style="min-width:0;flex:1"><h1>${esc(p.name || p.tag)}</h1>
      <div class="meta"><span class="num">${esc(p.tag)}</span>${p.clan_name ? `<span class="clan-pill">${esc(p.clan_name)}</span>` : ""}
        ${p.role ? `<span>${esc(ROLE_LABEL[p.role] || p.role)}</span>` : ""}${p.exp_level ? `<span>Nível ${n0(p.exp_level)}</span>` : ""}</div></div>
    ${extra}</div>`;
}
const gauge = (v, label, cls = "") => `<div class="gauge"><svg viewBox="0 0 36 36"><defs><linearGradient id="qgGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--acento)"/><stop offset="1" style="stop-color:var(--rosa-f)"/></linearGradient></defs><path class="g-bg" d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31"/>
  <path class="g-fg" stroke-dasharray="${clamp(v || 0).toFixed(1)}, 100" d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31"/></svg>
  <div class="g-v num">${pct(v)}</div><div class="g-l ${cls}">${esc(label)}</div></div>`;

const costLine = (cost) => Object.entries(cost || {}).filter(([, v]) => v > 0).sort((a, b) => "gedbx".indexOf(a[0]) - "gedbx".indexOf(b[0]))
  .map(([k, v]) => `<span class="res-pill"><i style="background:${RES_COLOR[k] || "var(--ceu-f, #7aa)"}"></i>${bigNum(v)} ${esc(RES_LABEL[k] || k)}</span>`).join("") || `<span class="muted">—</span>`;
const oreLine = (o) => `<span class="res-pill"><i style="background:#9fb7c9"></i>${bigNum(o[0])} brilhante</span><span class="res-pill"><i style="background:#c99b3b"></i>${bigNum(o[1])} reluzente</span><span class="res-pill"><i style="background:#8a5cf6"></i>${bigNum(o[2])} estelar</span>`;

export async function analise(view, { params: [tag], me }) {
  const [{ p, external, lookup }, cat] = await Promise.all([loadPlayer(tag), catalog()]);
  if (!p) return lookupPage(view, tag, lookup);
  const vex = external ? null : await api.village(tag).catch(() => null);
  const a = analyzeAccount(p, cat, vex);
  const [rl, rc] = rushLabel(a.rush), [dl, dc] = readinessLabel(a.readiness);
  const canPlan = !external;

  const healthRows = [...CATS.map(([k]) => a.cats[k]).filter((c) => c.count),
    ...(a.village?.sameTh ? [a.village.defenses, a.village.buildings].filter((c) => c.count) : [])];

  view.innerHTML = `
  <div class="stack">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <a class="muted" href="#/analise" style="font-size:13px">← Análise da conta</a>${searchBox()}</div>
    ${header(p, `<div style="display:flex;gap:8px;flex-wrap:wrap">
      ${external ? "" : `<a class="btn sm" href="#/jogador/${encodeURIComponent(p.tag)}">Perfil</a>`}
      <a class="btn sm" href="#/equipamentos/${encodeURIComponent(p.tag)}">Equipamentos</a>
      ${canPlan ? `<a class="btn sm primary" href="#/planejador/${encodeURIComponent(p.tag)}">Planejador</a>` : ""}
      <a class="btn sm ghost" href="#/comparar/${encodeURIComponent(p.tag)}/${encodeURIComponent(me?.tag && me.tag !== p.tag ? me.tag : "-")}">Comparar</a></div>`)}
    ${external ? `<div class="demo-banner">Jogador de fora dos clãs · dados buscados no jogo ${lookup?.updated_at ? date(lookup.updated_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}. Construções e defesas só entram com a exportação da vila.</div>` : ""}
    <div class="gauges card">
      ${gauge(a.readiness, dl, dc)}
      ${gauge(100 - a.rush, rl, rc)}
      ${gauge(a.strength, "Força da conta")}
      ${gauge(a.health, "Saúde geral")}
    </div>
    <div class="muted" style="font-size:12px;margin-top:-6px">Prontidão para guerra · Rush (100% = sem rush) · Força (CV e níveis contra o máximo do jogo) · Saúde (média das categorias no CV atual)</div>

    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Saúde da conta</h3><span class="hint">% do máximo do CV${a.th}</span></div>
        <div class="prog">${healthRows.map((c) => `
          <div class="prog-row"><span class="pr-label">${esc(c.label)}</span><div class="bar"><i style="width:${clamp(c.pct || 0)}%"></i></div>
            <span class="num" style="text-align:right">${pct(c.pct)}</span></div>`).join("")}</div>
        ${a.village ? (a.village.sameTh ? `<div class="muted" style="font-size:12px;margin-top:10px">Construções pela exportação de ${date(a.village.exportedAt, { day: "2-digit", month: "short" })}.</div>`
          : `<div class="muted" style="font-size:12px;margin-top:10px">A exportação da vila é de outro CV — importe de novo para incluir as construções.</div>`)
          : `<div class="muted" style="font-size:12px;margin-top:10px">Defesas, armadilhas e muros não vêm da API. ${external ? "" : `<a href="#/vila${me?.tag === p.tag ? "" : "/" + encodeURIComponent(p.tag)}">Importar a vila (JSON)</a> para incluir.`}</div>`}
      </div>
      <div class="card">
        <div class="card-h"><h3>Risco de rush</h3><span class="${rc}" style="font-weight:650">${esc(rl)} · ${pct(a.rush, 1)}</span></div>
        <div class="prog">${healthRows.filter((c) => c.rush != null).map((c) => `
          <div class="prog-row"><span class="pr-label">${esc(c.label)}</span><div class="bar warn"><i style="width:${clamp(c.rush)}%"></i></div>
            <span class="num ${c.rush >= 10 ? "bad-txt" : c.rush < 1 ? "good-txt" : ""}" style="text-align:right">${pct(c.rush, 1)}</span></div>`).join("")}</div>
        ${(() => {
          const r = healthRows.flatMap((c) => c.rushed || []).slice(0, 14);
          return r.length ? `<div class="sec-h"><h4>Abaixo do máximo do CV${a.th - 1}</h4></div><div class="pend">${r.map((u) => `<span class="pend-u" title="${esc(nome(u.name))}: ${u.level}, o CV anterior já permitia ${u.prev}">${unitIcon(u.name, 38)}<em>−${u.count ? u.rush : u.prev - u.level}</em></span>`).join("")}</div>`
            : `<div class="good-txt" style="margin-top:10px;font-size:13px">Nada atrasado em relação ao CV anterior.</div>`;
        })()}
      </div>
    </div>

    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Próximo salto de poder</h3></div>
        ${a.spike ? `<div class="spike">${unitIcon(a.spike.name, 56)}<div><b style="font-size:17px">${esc(nome(a.spike.name))}</b>
          <div class="num">${a.spike.count ? `${a.spike.count}× até o nível ${a.spike.cap}` : `nível ${a.spike.level} → ${a.spike.to}`}</div>
          <div class="muted" style="font-size:13px">${a.spike.cat === "equipment" ? `próximo marco · ${bigNum(a.spike.stepOre[0])} brilhante, ${bigNum(a.spike.stepOre[1])} reluzente${a.spike.stepOre[2] ? `, ${bigNum(a.spike.stepOre[2])} estelar` : ""}` : `${longDur(a.spike.stepTime)} · ${esc(a.spike.track)}`}</div>
          <div class="muted" style="font-size:12.5px">${esc(a.spike.why)}</div></div></div>` : `<div class="good-txt">Tudo no máximo para o CV${a.th}. Hora de subir de CV!</div>`}
      </div>
      <div class="card">
        <div class="card-h"><h3>Tempo para maximizar</h3><span class="hint">até o máximo do CV${a.th}</span></div>
        <div class="remain" style="grid-template-columns:repeat(3,1fr)">
          <div><small>Sem gastar (F2P)</small><b>${longDur(a.toMax.f2p)}</b></div>
          <div><small>Com Passe de Ouro</small><b>${longDur(a.toMax.gold)}</b></div>
          <div><small>Com gemas/itens</small><b>${longDur(a.toMax.gems)}</b></div>
        </div>
        <div class="list" style="margin-top:10px">${a.toMax.tracks.map(([l, t, s]) => `<div class="row"><div class="grow"><div class="title">${esc(l)}</div><div class="sub">${esc(s)}</div></div><b class="num">${longDur(t)}</b></div>`).join("")}</div>
        <div class="muted" style="font-size:12px;margin-top:8px">Estimativa: tempo puro das melhorias, com +15% de ociosidade no F2P, −20% do Passe de Ouro e metade do tempo usando poções, livros e martelos.</div>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><h3>Prioridade de melhorias</h3>${canPlan ? `<a class="hint" href="#/planejador/${encodeURIComponent(p.tag)}">montar plano →</a>` : ""}</div>
      ${a.priority.length ? `<div class="list">${a.priority.slice(0, 12).map((u, i) => `
        <div class="row"><span class="prio-n num">${i + 1}</span>${unitIcon(u.name, 36)}
          <div class="grow"><div class="title">${esc(nome(u.name))}${u.count ? ` <span class="muted">×${u.count}</span>` : ""} <span class="num muted">${u.locked ? "desbloquear" : `${u.level} → ${u.cap}`}</span></div>
            <div class="sub">${esc(u.why)} · ${esc(u.track)}</div></div>
          <div style="text-align:right;font-size:12.5px"><div class="num">${u.cat === "equipment" ? `${bigNum(u.ore[0])} br · ${bigNum(u.ore[1])} rel${u.ore[2] ? ` · ${bigNum(u.ore[2])} est` : ""}` : durU(u)}</div></div></div>`).join("")}</div>`
        : empty("Nada pendente", " A conta está no máximo do CV atual.")}
    </div>

    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Melhorias restantes</h3><span class="hint">${n0(a.remaining.levels)} níveis até o máx. do CV</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Categoria</th><th class="r">No máximo</th><th class="r">Níveis até o CV</th><th class="r">Até o máx. do jogo</th><th class="r">Tempo</th></tr></thead>
          <tbody>${healthRows.map((c) => `<tr><td>${esc(c.label)}</td><td class="r">${c.maxed}<span class="muted">/${c.count}</span></td>
            <td class="r">${n0(c.levels)}</td><td class="r">${c.levelsTop != null ? n0(c.levelsTop) : "—"}</td><td class="r">${c.key === "equipment" ? "minério" : longDur(c.time)}</td></tr>`).join("")}
            <tr style="font-weight:650"><td>Total</td><td></td><td class="r">${n0(a.remaining.levels)}</td><td class="r">${n0(a.remaining.levelsTop)}</td><td></td></tr></tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Recursos que faltam</h3><span class="hint">até o máximo do CV${a.th}</span></div>
        <div class="res-list">${costLine(a.resources)}</div>
        <div class="sec-h"><h4>Minério dos equipamentos</h4></div>
        <div class="res-list">${oreLine(a.ore)}</div>
        <div class="muted" style="font-size:12px;margin-top:8px">Custos do catálogo do jogo, sem descontos de eventos. Equipamentos contam só os que o jogador já tem.</div>
      </div>
    </div>
  </div>`;
  bindSearch(view);
}

// Jogador fora dos clãs: pede ao coletor para buscar no jogo
async function lookupPage(view, tag, lookup) {
  const pending = lookup && !lookup.data && lookup.status !== "erro";
  view.innerHTML = `<div class="stack">
    <div><a class="muted" href="#/analise" style="font-size:13px">← Análise da conta</a></div>
    <div class="card stack" style="max-width:560px">
      <h2 style="margin:0">${esc(tag)}</h2>
      ${lookup?.status === "erro" ? `<div class="bad-txt">${esc(lookup.message || "Não encontrei essa tag no jogo.")}</div>` : ""}
      ${pending ? `<div>Buscando no jogo… <span class="muted">leva uns 2 minutos. Esta tela atualiza sozinha.</span></div>${spinner()}`
        : `<div class="muted">Esse jogador não está nos clãs acompanhados. Posso buscar os dados dele direto no jogo (heróis, tropas, feitiços, pets e equipamentos).</div>
           <div><button class="btn primary" id="go">Buscar no jogo</button></div>`}
      ${searchBox()}
    </div></div>`;
  bindSearch(view);
  view.querySelector("#go")?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await api.requestTagLookup(tag); toast("Pedido enviado"); lookupPage(view, tag, { status: "pendente" }); }
    catch (err) { toast("Não deu: " + err.message); e.target.disabled = false; }
  });
  if (pending || view.querySelector(".spinner")) {
    const h = location.hash;
    const t = setInterval(async () => {
      if (location.hash !== h) { clearInterval(t); return; }
      const l = await api.tagLookup(tag).catch(() => null);
      if (l?.data || l?.status === "erro") { clearInterval(t); analise(view, { params: [tag] }); }
    }, 15000);
  }
}

// ---------------------------------------------------------------------------
// Tela: planejador de melhorias
// ---------------------------------------------------------------------------
const PKEY = (tag) => `qg.plano.${tag}`;
function simulate(items, units, builders = 5) {
  // simula a fila: laboratório e pets em sequência, construtores em paralelo, ferreiro só soma minério
  const now = Date.now();
  const lab = { t: 0 }, pets = { t: 0 }, slots = Array(builders).fill(0);
  const ore = [0, 0, 0];
  return items.map((it) => {
    const u = units.get(it.name);
    if (!u) return { ...it, missing: true };
    const from = Math.max(u.level, it.from ?? u.level);
    const to = Math.min(it.to, u.cap);
    const b = between(u.e, u.level, to);
    let end;
    if (u.cat === "equipment") { ore[0] += b.ore[0]; ore[1] += b.ore[1]; ore[2] += b.ore[2]; end = null; }
    else if (u.cat === "pets") { pets.t += b.time; end = now + pets.t * 1000; }
    else if (u.cat === "heroes") { slots.sort((x, y) => x - y); slots[0] += b.time; end = now + slots[0] * 1000; }
    else { lab.t += b.time; end = now + lab.t * 1000; }
    return { ...it, u, from, to, b, end, done: u.level >= it.to, oreAcc: [...ore] };
  });
}

export async function planner(view, { params: [tag], me }) {
  const [{ p, external }, cat, saved] = await Promise.all([loadPlayer(tag), catalog(), api.plan?.(tag).catch(() => null)]);
  if (!p) { view.innerHTML = empty("Jogador não encontrado"); return; }
  const a = analyzeAccount(p, cat);
  const units = new Map(a.units.map((u) => [u.name, u]));
  let local = null; try { local = JSON.parse(localStorage.getItem(PKEY(tag)) || "null"); } catch { /* */ }
  let items = (saved?.items || local || []).filter((it) => units.has(it.name));
  let fcat = "prio";
  let dirty = false;

  const save = async () => {
    try { localStorage.setItem(PKEY(tag), JSON.stringify(items)); } catch { /* */ }
    if (external) return;
    try { await api.savePlan(tag, items); dirty = false; toast("Plano salvo"); }
    catch { toast("Plano salvo só neste aparelho"); }
  };

  const candList = () => {
    const pend = a.units.filter((u) => u.level < u.cap && !items.some((i) => i.name === u.name));
    if (fcat === "prio") { const s = new Map(a.priority.map((u, i) => [u.name, i])); return pend.filter((u) => s.has(u.name)).sort((x, y) => s.get(x.name) - s.get(y.name)); }
    return pend.filter((u) => u.cat === fcat);
  };

  const draw = () => {
    const sim = simulate(items, units);
    const last = sim.filter((s) => s.end).map((s) => s.end).sort((x, y) => y - x)[0];
    const ore = sim.length ? sim[sim.length - 1].oreAcc || [0, 0, 0] : [0, 0, 0];
    const cost = sim.reduce((acc, s) => addCost(acc, s.b?.cost), {});
    view.innerHTML = `
    <div class="stack">
      <div><a class="muted" href="#/analise/${encodeURIComponent(tag)}" style="font-size:13px">← Análise de ${esc(p.name)}</a></div>
      <div class="topbar"><div><h1>Planejador de melhorias</h1><div class="sub">${esc(p.name)} · CV${p.th_level} · monte a ordem das evoluções e veja quando cada uma fica pronta</div></div>
        <div style="display:flex;gap:8px"><button class="btn" id="auto">Sugerir plano</button><button class="btn primary" id="save" ${dirty ? "" : ""}>Salvar</button></div></div>
      <div class="kpis">
        ${kpi("Itens no plano", n0(items.length), `${sim.filter((s) => s.done).length} concluído(s)`)}
        ${kpi("Termina em", last ? date(last, { day: "2-digit", month: "short", year: "numeric" }) : "—", last ? longDur((last - Date.now()) / 1000) : "")}
        ${kpi("Recursos", bigNum(sum(Object.values(cost))), Object.keys(cost).map((k) => RES_LABEL[k]).join(" · ") || "—")}
        ${kpi("Minério", bigNum(ore[0] + ore[1] + ore[2]), `${bigNum(ore[2])} estelar`)}
      </div>
      <div class="grid g2" style="align-items:start">
        <div class="card">
          <div class="card-h"><h3>Meu plano</h3><span class="hint">ordem = prioridade</span></div>
          ${sim.length ? `<div class="list">${sim.map((s, i) => s.missing ? "" : `
            <div class="row ${s.done ? "done-row" : ""}"><span class="prio-n num">${i + 1}</span>${unitIcon(s.name, 34)}
              <div class="grow"><div class="title">${esc(nome(s.name))} <span class="num muted">${s.u.level} → ${s.to}</span> ${s.done ? `<span class="good-txt">✓ feito</span>` : ""}</div>
                <div class="sub">${esc(TRACK[s.u.cat])} · ${s.u.cat === "equipment" ? `${bigNum(s.b.ore[0])} br · ${bigNum(s.b.ore[1])} rel${s.b.ore[2] ? ` · ${bigNum(s.b.ore[2])} est` : ""}` : `${longDur(s.b.time)}${s.end ? ` · pronto ~${date(s.end, { day: "2-digit", month: "short" })}` : ""}`}</div></div>
              <div class="plan-act"><button class="icon-btn sm" data-up="${i}" aria-label="Subir">↑</button><button class="icon-btn sm" data-down="${i}" aria-label="Descer">↓</button><button class="icon-btn sm" data-del="${i}" aria-label="Tirar">✕</button></div></div>`).join("")}</div>`
            : empty("Plano vazio", " Adicione melhorias da lista ao lado ou toque em “Sugerir plano”.")}
          <div class="muted" style="font-size:12px;margin-top:10px">Datas supõem laboratório e casa dos pets sempre ocupados e os heróis divididos entre 5 construtores, sem poções. Itens já evoluídos no jogo aparecem como feitos.</div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Adicionar</h3></div>
          <div class="chips" id="fc" style="margin-bottom:8px">${[["prio", "Prioridade"], ...CATS.map(([k, l]) => [k, l])].map(([k, l]) => `<button class="chip ${k === fcat ? "on" : ""}" data-c="${k}">${l}</button>`).join("")}</div>
          <div class="list">${candList().slice(0, 40).map((u) => `
            <div class="row">${unitIcon(u.name, 30)}<div class="grow"><div class="title">${esc(nome(u.name))} <span class="num muted">${u.level} → ${u.cap}</span></div>
              <div class="sub">${esc(CAT_LABEL[u.cat])} · ${u.cat === "equipment" ? `${bigNum(u.ore[0] + u.ore[1] + u.ore[2])} minério` : durU(u)}</div></div>
              <button class="btn sm" data-add="${esc(u.name)}">+ Plano</button></div>`).join("") || empty("Nada pendente aqui")}</div>
        </div>
      </div>
    </div>`;
    view.querySelectorAll("#fc .chip").forEach((b) => b.addEventListener("click", () => { fcat = b.dataset.c; draw(); }));
    view.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => { const u = units.get(b.dataset.add); items.push({ name: u.name, to: u.cap, from: u.level }); dirty = true; draw(); }));
    view.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { items.splice(+b.dataset.del, 1); dirty = true; draw(); }));
    view.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.up; if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; dirty = true; draw(); } }));
    view.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.down; if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; dirty = true; draw(); } }));
    view.querySelector("#auto").addEventListener("click", () => {
      const have = new Set(items.map((i) => i.name));
      for (const u of a.priority.filter((x) => !x.count && !have.has(x.name)).slice(0, 12)) items.push({ name: u.name, to: u.cap, from: u.level });
      dirty = true; draw();
    });
    view.querySelector("#save").addEventListener("click", save);
  };
  draw();
}

// ---------------------------------------------------------------------------
// Tela: equipamentos de herói
// ---------------------------------------------------------------------------
export async function equipamentos(view, { params: [tag] }) {
  const [{ p }, cat] = await Promise.all([loadPlayer(tag), catalog()]);
  if (!p) { view.innerHTML = empty("Jogador não encontrado"); return; }
  const a = analyzeAccount(p, cat);
  const heroOf = HERO_BY_SLUG(cat);
  const owned = new Map(a.cats.equipment.list.map((u) => [u.name, u]));
  const allEq = Object.values(cat).filter((e) => e.c === "hero-equipment");
  const heroes = [...new Set(allEq.map((e) => e.h))].sort((x, y) => Object.keys(HERO_W).indexOf(heroOf[x]) - Object.keys(HERO_W).indexOf(heroOf[y]));
  const heroLv = new Map((p.heroes || []).map((h) => [h.name, h]));

  const marks = (u) => u.e.lv.filter((l) => (l[4] || 0) > 0).map((l) => l[0]);
  const nextBp = (u) => marks(u).find((m) => m > u.level && m <= u.cap);
  const card = (e) => {
    const u = owned.get(e.n);
    const tier = tierOf(e.n);
    if (!u) return `<div class="eq locked">${unitIcon(e.n, 40)}<div class="grow"><div class="title">${esc(nome(e.n))}</div>
      <div class="sub">${e.ra === "Epic" ? "Épico" : "Comum"} · tier ${tier} · ainda não tem</div></div></div>`;
    const bp = nextBp(u), b = bp ? between(u.e, u.level, bp) : null;
    const ms = marks(u);
    return `<div class="eq ${u.level >= u.cap ? "max" : ""}">${unitIcon(e.n, 44)}
      <div class="grow" style="min-width:0">
        <div class="title">${esc(nome(e.n))} ${u.equipped ? `<span class="type normal">equipado</span>` : ""} <span class="tier t${tier}">${tier}</span></div>
        <div class="sub">${e.ra === "Epic" ? "Épico" : "Comum"} · nível <b class="num">${u.level}</b><span class="muted">/${u.cap}${u.cap < u.top ? ` (jogo ${u.top})` : ""}</span></div>
        <div class="bar bp" style="margin-top:6px"><i style="width:${(u.level / u.top) * 100}%"></i>${ms.map((m) => `<s style="left:${(m / u.top) * 100}%" class="${m <= u.level ? "ok" : m > u.cap ? "off" : ""}"></s>`).join("")}</div>
        <div class="sub" style="margin-top:4px">${bp ? `Próximo marco: nível ${bp} · ${bigNum(b.ore[0])} brilhante · ${bigNum(b.ore[1])} reluzente${b.ore[2] ? ` · ${bigNum(b.ore[2])} estelar` : ""}`
          : u.level >= u.cap ? `<span class="good-txt">No máximo do CV${a.th}</span>` : "—"}</div>
      </div></div>`;
  };

  // Minério Estelar: épicos que tem, ordenados pelo tier e pelo quanto faltam para o próximo marco
  const starry = a.cats.equipment.list.filter((u) => u.rarity === "Epic" && u.level < u.cap)
    .map((u) => { const bp = nextBp(u); return { u, bp, b: bp ? between(u.e, u.level, bp) : between(u.e, u.level, u.cap) }; })
    .sort((x, y) => TIER_W[y.u.tier] - TIER_W[x.u.tier] || (y.u.equipped - x.u.equipped) || x.b.ore[2] - y.b.ore[2]);

  view.innerHTML = `
  <div class="stack">
    <div><a class="muted" href="#/analise/${encodeURIComponent(tag)}" style="font-size:13px">← Análise de ${esc(p.name)}</a></div>
    <div class="topbar"><div><h1>Equipamentos de herói</h1><div class="sub">${esc(p.name)} · CV${p.th_level} · todos os níveis numa tela, com os marcos (a cada 3 níveis o equipamento dá um salto)</div></div></div>
    <div class="kpis">
      ${kpi("Equipamentos", `${owned.size}<span class="muted" style="font-size:.6em">/${allEq.length}</span>`, `${a.cats.equipment.maxed} no máximo do CV`)}
      ${kpi("Minério brilhante", bigNum(a.ore[0]), "para maximizar os que tem")}
      ${kpi("Minério reluzente", bigNum(a.ore[1]), "para maximizar os que tem")}
      ${kpi("Minério estelar", bigNum(a.ore[2]), "só os épicos usam")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Onde usar o Minério Estelar primeiro</h3><span class="hint">épicos, pelo tier e pelo marco mais perto</span></div>
      ${starry.length ? `<div class="list">${starry.slice(0, 6).map(({ u, bp, b }, i) => `<div class="row"><span class="prio-n num">${i + 1}</span>${unitIcon(u.name, 34)}
        <div class="grow"><div class="title">${esc(nome(u.name))} <span class="tier t${u.tier}">${u.tier}</span> ${u.equipped ? `<span class="type normal">equipado</span>` : ""}</div>
          <div class="sub">nível ${u.level} → ${bp || u.cap} · ${bigNum(b.ore[2])} estelar, ${bigNum(b.ore[1])} reluzente, ${bigNum(b.ore[0])} brilhante</div></div></div>`).join("")}</div>`
        : empty("Nenhum épico para evoluir", " Os épicos vêm dos eventos e da loja.")}
      <div class="muted" style="font-size:12px;margin-top:10px">O tier é uma sugestão inicial do app (veja o guia de equipamentos). Priorize os que você realmente usa em guerra.</div>
    </div>
    ${heroes.map((h) => {
      const hn = heroOf[h];
      const list = allEq.filter((e) => e.h === h).sort((x, y) => (owned.has(y.n) - owned.has(x.n)) || ((y.ra === "Epic") - (x.ra === "Epic")));
      const hl = heroLv.get(hn);
      return `<div class="card"><div class="card-h"><h3 style="display:flex;gap:10px;align-items:center">${unitIcon(hn, 32)} ${esc(nome(hn))}</h3>
        <span class="hint">${hl ? `nível ${hl.level}` : "não desbloqueado"}</span></div>
        <div class="eq-grid">${list.map(card).join("")}</div></div>`;
    }).join("")}
  </div>`;
}

// ---------------------------------------------------------------------------
// Tela: comparar duas vilas
// ---------------------------------------------------------------------------
export async function comparar(view, { params: [ta, tb], clanTag, me }) {
  const [list, cat] = await Promise.all([api.players({ clan: clanTag }).catch(() => []), catalog()]);
  const A = ta && ta !== "-" ? (await loadPlayer(ta)).p : null;
  const B = tb && tb !== "-" ? (await loadPlayer(tb)).p : null;
  const opts = (sel) => `<option value="-">Escolha…</option>${list.map((p) => `<option value="${esc(p.tag)}" ${p.tag === sel ? "selected" : ""}>${esc(p.name)} · CV${p.th_level}</option>`).join("")}`;
  const aa = A && analyzeAccount(A, cat), ab = B && analyzeAccount(B, cat);

  const cmp = (x, y, higher = true) => (x == null || y == null || Math.abs(x - y) < 0.05 ? ["", ""] : (x > y) === higher ? ["good-txt", ""] : ["", "good-txt"]);
  const line = (label, x, y, f = pct, higher = true) => { const [c1, c2] = cmp(x, y, higher); return `<tr><td>${esc(label)}</td><td class="r ${c1}"><b>${f(x)}</b></td><td class="r ${c2}"><b>${f(y)}</b></td></tr>`; };

  const unitTable = () => {
    const names = new Map();
    for (const u of [...aa.units, ...ab.units]) if (!(u.level === 0 && u.locked)) names.set(u.name, u.cat);
    return CATS.map(([k, l]) => {
      const ns = [...names].filter(([, c]) => c === k).map(([n]) => n);
      if (!ns.length) return "";
      const ga = new Map(aa.units.map((u) => [u.name, u])), gb = new Map(ab.units.map((u) => [u.name, u]));
      return `<tr class="grp"><td colspan="3">${esc(l)}</td></tr>${ns.map((n) => {
        const x = ga.get(n)?.level || 0, y = gb.get(n)?.level || 0;
        return `<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${unitIcon(n, 24)}${esc(nome(n))}</span></td>
          <td class="r num ${x > y ? "good-txt" : ""}">${x || "—"}</td><td class="r num ${y > x ? "good-txt" : ""}">${y || "—"}</td></tr>`;
      }).join("")}`;
    }).join("");
  };

  view.innerHTML = `
  <div class="stack">
    <div class="topbar"><div><h1>Comparar vilas</h1><div class="sub">Lado a lado: índices, categorias e cada unidade</div></div></div>
    <div class="card"><div class="cmp-pick">
      <div class="field"><label>Vila A</label><select class="select" id="pa">${opts(A?.tag)}</select></div>
      <div class="field"><label>Vila B</label><select class="select" id="pb">${opts(B?.tag)}</select></div>
      <div class="field"><label>ou uma tag</label><input class="input" id="pt" placeholder="#TAG para a vila B"></div>
    </div></div>
    ${aa && ab ? `
    <div class="card"><div class="table-wrap"><table>
      <thead><tr><th></th><th class="r">${esc(A.name)} <span class="th">CV${A.th_level}</span></th><th class="r">${esc(B.name)} <span class="th">CV${B.th_level}</span></th></tr></thead>
      <tbody>
        ${line("Centro de Vila", A.th_level, B.th_level, (v) => `CV${v}`)}
        ${line("Prontidão para guerra", aa.readiness, ab.readiness)}
        ${line("Rush (menor é melhor)", aa.rush, ab.rush, (v) => pct(v, 1), false)}
        ${line("Força da conta", aa.strength, ab.strength)}
        ${CATS.map(([k, l]) => line(l, aa.cats[k].pct, ab.cats[k].pct)).join("")}
        ${line("Tempo para maximizar", aa.toMax.pure, ab.toMax.pure, longDur, false)}
        ${line("Estrelas de guerra", A.war_stars, B.war_stars, n0)}
        ${unitTable()}
      </tbody></table></div>
      <div class="muted" style="font-size:12px;margin-top:10px">Os % são em relação ao máximo do CV de cada um. Nada da vila comparada é guardado.</div></div>`
      : empty("Escolha duas vilas", " Use as listas acima ou digite uma tag.")}
  </div>`;
  const go = (a, b) => { location.hash = `#/comparar/${encodeURIComponent(a || "-")}/${encodeURIComponent(b || "-")}`; };
  view.querySelector("#pa").addEventListener("change", (e) => go(e.target.value, B?.tag || tb));
  view.querySelector("#pb").addEventListener("change", (e) => go(A?.tag || ta, e.target.value));
  view.querySelector("#pt").addEventListener("change", (e) => { const t = normTag(e.target.value); if (t) go(A?.tag || ta || me?.tag, t); });
}

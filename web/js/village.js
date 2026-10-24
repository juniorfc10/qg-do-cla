// "Minha vila": lê a exportação de dados do jogo e cruza com o catálogo (níveis por CV, tempos, quantidades).
import { esc, n0, pct, date, toast, empty, thImg, unitIcon, nome } from "./ui.js";

let CATALOG = null;
export async function catalog() {
  if (!CATALOG) CATALOG = await (await fetch("data/catalogo.json")).json();
  return CATALOG;
}

const BUILDING_CATS = { "town-hall": "Centro de Vila", defenses: "Defesas", "crafted-defenses": "Defesas", "army-buildings": "Exército",
  "resource-buildings": "Recursos", traps: "Armadilhas", guardians: "Guardiões", other: "Outros", "builder-hall": "Casa do Construtor" };
const ORDER = ["Defesas", "Exército", "Recursos", "Armadilhas", "Guardiões", "Outros"];

// ---------------------------------------------------------------------------
// Leitura da exportação
// ---------------------------------------------------------------------------

/** Valida e normaliza o texto colado. Lança erro com mensagem clara se não for uma exportação. */
export function parseExport(text) {
  let d;
  try { d = JSON.parse(String(text || "").trim()); } catch { throw new Error("Esse texto não é a exportação do jogo. Copie de novo em Configurações → Mais configurações → Exportação de dados."); }
  if (!d || typeof d !== "object" || !Array.isArray(d.buildings)) throw new Error("A exportação não tem as construções. Copie de novo no jogo.");
  return d;
}

function iconFor(entry, builder) {
  const slug = entry?.s || "";
  const unitCats = ["troops", "spells", "heroes", "hero-equipment", "pets", "siege-machines"];
  if (unitCats.includes(entry?.c)) return unitIcon(entry.n, 40, builder);
  const n = nome(entry?.n || "?");
  return `<span class="uico" style="width:40px;height:40px" title="${esc(n)}"><b>${esc(n[0] || "?")}</b><img src="img/construcoes/${builder ? "bb-" : ""}${esc(slug)}.webp" alt="" loading="lazy" onerror="this.remove()"></span>`;
}

/** Maior nível liberado para o CV (ou CC, na vila do construtor). */
function maxFor(entry, hall) {
  if (!entry) return null;
  let m = 0;
  for (const [lv, req] of entry.lv) if (req == null || req <= hall) m = Math.max(m, lv);
  return m || null;
}
function countFor(entry, hall) {
  if (!entry?.q) return null;
  let c = null;
  for (const [h, n] of entry.q) if (h <= hall) c = n;
  return c;
}
function timeTo(entry, from, to) {
  let t = 0;
  for (const [lv, , s] of entry.lv) if (lv > from && lv <= to) t += s || 0;
  return t;
}
const fmtDur = (s) => {
  s = Math.max(0, Math.round(s));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}min`;
  return `${m}min ${s % 60}s`;
};

/** Monta toda a análise da vila a partir da exportação. */
export function analyze(data, cat, exportedAtMs) {
  const ts = (data.timestamp ? data.timestamp * 1000 : exportedAtMs) || Date.now();
  const items = (key) => (Array.isArray(data[key]) ? data[key] : []).filter((x) => x && typeof x === "object" && x.data);
  const th = items("buildings").find((x) => x.data === 1000001)?.lvl || 1;
  const thWeapon = items("buildings").find((x) => x.data === 1000001)?.weapon || null;
  const bhEntry = Object.entries(cat).find(([, e]) => e.c === "builder-hall");
  const bh = bhEntry ? items("buildings2").find((x) => String(x.data) === bhEntry[0])?.lvl || 0 : 0;

  const active = [];
  const pushActive = (x, e, group, builder) => {
    if (!x.timer || !e) return;
    const total = timeTo(e, x.lvl, x.lvl + 1) || x.timer;
    active.push({ name: e.n, entry: e, from: x.lvl, to: x.lvl + 1, total, endsAt: ts + x.timer * 1000, group, builder });
  };

  // construções agrupadas por tipo
  const groupBuildings = (keys, hall, builder) => {
    const by = new Map();
    for (const key of keys) for (const x of items(key)) {
      const e = cat[String(x.data)];
      if (!e || e.c === "walls" || e.c === "town-hall" || e.c === "builder-hall") { if (e && (e.c === "town-hall" || e.c === "builder-hall")) pushActive(x, e, builder ? "bb" : "builders", builder); continue; }
      const cnt = x.cnt || 1;
      if (x.lvl == null && x.types) x.lvl = maxFor(e, hall) || 1; // estação de criação: módulos não têm nível único
      if (!by.has(x.data)) by.set(x.data, { id: x.data, e, levels: [], count: 0 });
      const g = by.get(x.data);
      g.count += cnt;
      g.levels.push([x.lvl || 0, cnt]);
      pushActive(x, e, builder ? "bb" : "builders", builder);
    }
    const out = [];
    for (const g of by.values()) {
      const max = maxFor(g.e, hall) || Math.max(...g.levels.map((l) => l[0]));
      const expected = countFor(g.e, hall);
      const merged = new Map();
      for (const [l, c] of g.levels) merged.set(l, (merged.get(l) || 0) + c);
      const levels = [...merged.entries()].sort((a, b) => b[0] - a[0]);
      const done = levels.reduce((a, [l, c]) => a + Math.min(l, max) * c, 0);
      // Não acusa "falta construir": desde a fusão de construções (canhão → ricochete, torre de arqueiras →
      // multiarqueira etc.) a quantidade da tabela por CV não bate mais com a vila real.
      const missing = 0;
      const need = (g.count + missing) * max;
      const remaining = levels.reduce((a, [l, c]) => a + timeTo(g.e, l, max) * c, 0) + missing * timeTo(g.e, 0, max);
      out.push({ ...g, max, expected, levels, missing, pct: need ? (done / need) * 100 : 100, remaining,
        group: BUILDING_CATS[g.e.c] || "Outros" });
    }
    return out;
  };

  const home = groupBuildings(["buildings", "traps"], th, false);
  const builder = groupBuildings(["buildings2", "traps2"], bh, true);

  // muros
  const walls = (key, hall) => {
    const list = items(key).filter((x) => cat[String(x.data)]?.c === "walls");
    if (!list.length) return null;
    const e = cat[String(list[0].data)];
    const max = maxFor(e, hall);
    const by = new Map();
    for (const x of list) by.set(x.lvl, (by.get(x.lvl) || 0) + (x.cnt || 1));
    const total = [...by.values()].reduce((a, b) => a + b, 0);
    const atMax = [...by.entries()].filter(([l]) => l >= max).reduce((a, [, c]) => a + c, 0);
    return { max, total, atMax, levels: [...by.entries()].sort((a, b) => b[0] - a[0]), expected: countFor(e, hall) };
  };

  // unidades (heróis, tropas, feitiços, cerco, pets, equipamentos)
  const units = (key, group, hall, builder) => items(key).map((x) => {
    const e = cat[String(x.data)];
    if (!e) return null;
    pushActive(x, e, group, builder);
    const max = maxFor(e, hall) || x.lvl;
    return { name: e.n, entry: e, level: x.lvl || 0, max, remaining: timeTo(e, x.lvl || 0, max) };
  }).filter(Boolean);

  const heroes = units("heroes", "builders", th, false);
  const army = {
    "Heróis": heroes,
    "Equipamentos": units("equipment", "none", th, false),
    "Tropas": units("units", "lab", th, false),
    "Feitiços": units("spells", "lab", th, false),
    "Máquinas de cerco": units("siege_machines", "lab", th, false),
    "Pets": units("pets", "pets", th, false),
  };
  const armyBB = { "Heróis": units("heroes2", "bb", bh, true), "Tropas": units("units2", "bblab", bh, true) };

  const huts = home.find((g) => g.e.s === "builders-hut")?.count || 5;
  const sumPct = (list, lvKey = "level") => {
    const m = list.reduce((a, u) => a + (u.max || 0), 0);
    return m ? (list.reduce((a, u) => a + Math.min(u[lvKey] ?? 0, u.max || 0), 0) / m) * 100 : null;
  };
  const buildPct = (() => {
    const need = home.reduce((a, g) => a + (g.count + g.missing) * g.max, 0);
    const done = home.reduce((a, g) => a + g.levels.reduce((x, [l, c]) => x + Math.min(l, g.max) * c, 0), 0);
    return need ? (done / need) * 100 : null;
  })();
  const labList = [...army["Tropas"], ...army["Feitiços"], ...army["Máquinas de cerco"]];

  return {
    ts, th, thWeapon, bh, home, builder, active: active.sort((a, b) => a.endsAt - b.endsAt),
    walls: walls("buildings", th), walls2: walls("buildings2", bh), army, armyBB, huts,
    pct: { build: buildPct, lab: sumPct(labList), heroes: sumPct(heroes), pets: sumPct(army["Pets"]) },
    remaining: {
      builders: home.reduce((a, g) => a + g.remaining, 0) + heroes.reduce((a, u) => a + u.remaining, 0),
      lab: labList.reduce((a, u) => a + u.remaining, 0),
      pets: army["Pets"].reduce((a, u) => a + u.remaining, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------
let ticker = null;

const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;
const GROUP_LABEL = { builders: "Construtores", lab: "Laboratório", pets: "Casa dos Pets", bb: "Vila do construtor", bblab: "Laboratório estelar" };

function activeRow(a) {
  return `<div class="up-row" data-end="${a.endsAt}" data-total="${a.total * 1000}">
    ${iconFor(a.entry, a.builder)}
    <div class="up-body">
      <div class="up-h"><b>${esc(nome(a.name))}</b><span class="muted num">nível ${a.from} → ${a.to}</span><span class="up-left num"></span></div>
      <div class="bar up-bar"><i></i></div>
    </div></div>`;
}

function tick(root) {
  const now = Date.now();
  root.querySelectorAll(".up-row").forEach((el) => {
    const end = +el.dataset.end, total = +el.dataset.total || 1;
    const left = end - now;
    const p = Math.min(100, Math.max(0, (1 - left / total) * 100));
    el.querySelector(".up-bar > i").style.width = p + "%";
    el.querySelector(".up-left").textContent = left > 0 ? `faltam ${fmtDur(left / 1000)}` : "pronto — abra o jogo";
    el.classList.toggle("done", left <= 0);
  });
}

function buildingRows(list, builder) {
  return list.sort((a, b) => a.pct - b.pct || a.e.n.localeCompare(b.e.n)).map((g) => `
    <div class="b-row">
      ${iconFor(g.e, builder)}
      <div class="b-body">
        <div class="b-h"><b>${esc(nome(g.e.n))}</b><span class="muted num">${g.count > 1 ? `${g.count}× · ` : ""}máx. ${g.max}</span>
          ${g.missing ? `<span class="type friendly">falta construir ${g.missing}</span>` : ""}</div>
        <div class="lv-chips">${g.levels.map(([l, c]) => `<span class="lv ${l >= g.max ? "ok" : ""}">nv ${l}${c > 1 ? ` ×${c}` : ""}</span>`).join("")}</div>
        <div class="bar"><i style="width:${Math.min(100, g.pct)}%"></i></div>
      </div>
      <span class="b-pct num ${g.pct >= 100 ? "good-txt" : ""}">${g.pct >= 100 ? "✓" : pct(g.pct)}</span>
    </div>`).join("");
}

function unitsBlock(groups, builder) {
  return Object.entries(groups).filter(([, l]) => l.length).map(([label, list]) => {
    const lv = list.reduce((a, u) => a + Math.min(u.level, u.max), 0), mx = list.reduce((a, u) => a + u.max, 0);
    const pend = list.filter((u) => u.level < u.max).sort((a, b) => (b.max - b.level) - (a.max - a.level));
    return `<div class="vcat">
      <div class="vcat-ico">${iconFor(list[0].entry, builder)}</div>
      <div class="vcat-body">
        <div class="vcat-h"><b class="num">${n0(lv)}</b><span class="muted num"> / ${n0(mx)}</span><span class="vcat-l">${esc(label)}</span></div>
        <div class="bar"><i style="width:${mx ? Math.min(100, (lv / mx) * 100) : 0}%"></i></div>
        ${pend.length ? `<div class="pend">${pend.map((u) => `<span class="pend-u" title="${esc(nome(u.name))}: ${u.level}/${u.max}">${unitIcon(u.name, 38, builder)}<em>+${u.max - u.level}</em></span>`).join("")}</div>`
          : `<div class="maxed">Tudo no máximo do CV</div>`}
      </div></div>`;
  }).join("");
}

function wallsBlock(w, label) {
  if (!w) return "";
  const maxCount = Math.max(...w.levels.map(([, c]) => c));
  return `<div class="card">
    <div class="card-h"><h3>${esc(label)}</h3><span class="hint">${n0(w.atMax)} de ${n0(w.total)} no nível máximo (${w.max})</span></div>
    <div class="walls">${w.levels.map(([l, c]) => `
      <div class="w-row"><span class="w-l num ${l >= w.max ? "good-txt" : ""}">nv ${l}</span>
        <div class="bar"><i style="width:${(c / maxCount) * 100}%;${l >= w.max ? "background:var(--menta-f)" : ""}"></i></div>
        <span class="num">${n0(c)}</span></div>`).join("")}</div>
    ${w.expected && w.total < w.expected ? `<div class="muted" style="font-size:12px;margin-top:8px">Faltam ${w.expected - w.total} muros para o total do CV.</div>` : ""}
  </div>`;
}

/**
 * Desenha a vila. exp = linha de village_exports (ou null). opts: { editable, player, onSave }
 */
export async function renderVillage(host, exp, opts = {}) {
  clearInterval(ticker);
  const cat = await catalog();
  const p = opts.player || {};
  const pasteBox = `
    <details class="card paste" ${exp ? "" : "open"}>
      <summary><b>${exp ? "Atualizar dados da vila" : "Enviar os dados da sua vila"}</b><span class="muted"> · leva 10 segundos</span></summary>
      <ol class="steps">
        <li>No jogo, abra <b>Configurações → Mais configurações</b>.</li>
        <li>Role até <b>Exportação de dados</b> e toque em <b>Copiar</b>.</li>
        <li>Cole aqui embaixo e toque em <b>Salvar</b>.</li>
      </ol>
      <textarea class="input" id="vx" rows="4" placeholder='Cole aqui (começa com {"tag":"#...)'></textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="vsave" type="button">Salvar</button>
        <span class="muted" style="font-size:12.5px;align-self:center">A exportação não tem senha nem dados da sua conta. Só você, os líderes/colíderes e os admins do QG veem.</span></div>
    </details>`;

  if (!exp) {
    host.innerHTML = (opts.editable ? pasteBox : "") + (opts.editable ? "" : empty("Esse jogador ainda não enviou os dados da vila"));
    bindSave(host, opts);
    return;
  }

  const a = analyze(exp.data, cat, new Date(exp.exported_at).getTime());
  const ageH = (Date.now() - a.ts) / 36e5;
  const groups = new Map();
  for (const it of a.active) { if (!groups.has(it.group)) groups.set(it.group, []); groups.get(it.group).push(it); }
  const busyBuilders = (groups.get("builders") || []).length;
  const labBusy = (groups.get("lab") || []).length;
  const petsBusy = (groups.get("pets") || []).length;
  const byCat = new Map();
  for (const g of a.home) { if (!byCat.has(g.group)) byCat.set(g.group, []); byCat.get(g.group).push(g); }

  host.innerHTML = `
  <div class="stack">
    <div class="hero">
      ${thImg(a.th, 76)}
      <div style="min-width:0"><h1>${esc(p.name || exp.player_tag)}</h1>
        <div class="meta"><span class="num">${esc(exp.player_tag)}</span>
          <span>CV${a.th}${a.thWeapon ? ` · arma nível ${a.thWeapon}` : ""}</span>${a.bh ? `<span>CC${a.bh}</span>` : ""}
          <span class="${ageH > 48 ? "bad-txt" : ""}">dados de ${date(a.ts, { day: "2-digit", month: "short" })} às ${new Date(a.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${ageH > 48 ? " · desatualizado" : ""}</span>
          ${p.tag ? `<a class="clan-pill" href="#/jogador/${encodeURIComponent(p.tag)}">perfil completo →</a>` : ""}</div></div>
    </div>
    ${opts.editable ? pasteBox : ""}
    <div class="kpis">
      ${kpi("Construções", pct(a.pct.build), `do máximo do CV${a.th}`)}
      ${kpi("Laboratório", pct(a.pct.lab), "tropas, feitiços e cerco")}
      ${kpi("Heróis", pct(a.pct.heroes), `do máximo do CV${a.th}`)}
      ${kpi("Muros no máximo", a.walls ? `${n0(a.walls.atMax)}<span style="font-size:18px">/${n0(a.walls.total)}</span>` : "—", a.walls ? `nível ${a.walls.max}` : "")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Em andamento</h3><span class="hint">construtores ${busyBuilders}/${a.huts} · laboratório ${labBusy ? "ocupado" : "livre"} · pets ${petsBusy ? "ocupado" : "livre"}</span></div>
      ${a.active.length ? [...groups.entries()].map(([g, list]) => `
        <div class="sec-h"><h4>${esc(GROUP_LABEL[g] || g)}</h4><span class="muted" style="font-size:12.5px">${list.length}${g === "builders" ? ` de ${a.huts}` : ""}</span></div>
        <div class="up-list">${list.map(activeRow).join("")}</div>`).join("")
        : empty("Nada evoluindo nessa exportação", " Construtores e laboratório estavam livres quando você copiou os dados.")}
      ${busyBuilders < a.huts ? `<div class="free-note">${a.huts - busyBuilders} construtor(es) livre(s)</div>` : ""}
      <div class="muted" style="font-size:12px;margin-top:10px">O tempo conta a partir do momento em que os dados foram copiados. Poções e boosts não entram; se usar, copie de novo.</div>
    </div>
    <div class="card">
      <div class="card-h"><h3>Para fechar o CV${a.th}</h3><span class="hint">tempo de melhoria somado, sem boosts</span></div>
      <div class="remain">
        <div><span class="muted">Construtores</span><b class="num">${fmtDur(a.remaining.builders)}</b><small class="muted">${a.huts} construtores ≈ ${fmtDur(a.remaining.builders / a.huts)}</small></div>
        <div><span class="muted">Laboratório</span><b class="num">${fmtDur(a.remaining.lab)}</b></div>
        <div><span class="muted">Casa dos pets</span><b class="num">${fmtDur(a.remaining.pets)}</b></div>
      </div>
    </div>
    ${wallsBlock(a.walls, "Muros")}
    <div class="card">
      <div class="card-h"><h3>Construções</h3><span class="hint">por tipo, do mais atrasado para o mais adiantado</span></div>
      ${ORDER.filter((g) => byCat.has(g)).map((g) => `<div class="sec-h"><h4>${esc(g)}</h4></div><div class="b-list">${buildingRows(byCat.get(g), false)}</div>`).join("")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Exército</h3><span class="hint">o selo mostra quantos níveis faltam no CV atual</span></div>
      ${unitsBlock(a.army, false)}
    </div>
    ${a.builder.length ? `<div class="card">
      <div class="card-h"><h3>Vila do construtor</h3><span class="hint">CC${a.bh}</span></div>
      ${unitsBlock(a.armyBB, true)}
      <div class="sec-h"><h4>Construções</h4></div><div class="b-list">${buildingRows(a.builder, true)}</div>
    </div>` : ""}
    ${wallsBlock(a.walls2, "Muros da vila do construtor")}
  </div>`;

  tick(host);
  ticker = setInterval(() => { if (!document.body.contains(host)) { clearInterval(ticker); return; } tick(host); }, 1000);
  bindSave(host, opts);
}

function bindSave(host, opts) {
  const btn = host.querySelector("#vsave");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    let d;
    try { d = parseExport(host.querySelector("#vx").value); } catch (e) { toast(e.message); return; }
    if (opts.tag && d.tag && d.tag.toUpperCase() !== opts.tag.toUpperCase()) {
      toast(`Essa exportação é da vila ${d.tag}, mas sua conta está ligada a ${opts.tag}.`); return;
    }
    btn.disabled = true;
    try {
      await opts.onSave(d);
      toast("Vila atualizada");
    } catch (e) { btn.disabled = false; toast("Erro: " + e.message); }
  });
}

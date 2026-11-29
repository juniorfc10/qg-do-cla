// Página Eventos: calendário, raides de fim de semana, capital do clã, jogos do clã e avisos dos admins.
import { api } from "./api.js";
import { esc, n0, date, dateTime, toast, empty, spinner, th } from "./ui.js";
import { lineChart } from "./charts.js";

const DIST_PT = {
  "Capital Peak": "Pico da Capital", "Barbarian Camp": "Campo dos Bárbaros", "Wizard Valley": "Vale dos Magos",
  "Balloon Lagoon": "Lagoa dos Balões", "Builder's Workshop": "Oficina do Construtor", "Dragon Cliffs": "Penhasco dos Dragões",
  "Golem Quarry": "Pedreira do Golem", "Skeleton Park": "Parque dos Esqueletos", "Goblin Mines": "Minas dos Goblins",
};
const dist = (n) => DIST_PT[n] || n;
const GAMES_CAP = 10000;            // pontuação máxima individual dos jogos (como aparece no jogo)
const TIPO = { evento: ["Evento", "lilas"], loja: ["Loja", "sol"], gratis: ["Grátis", "menta"], aviso: ["Aviso", "ceu"] };

const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

// ---------------------------------------------------------------------------
// Calendário (datas fixas do jogo, em UTC)
// ---------------------------------------------------------------------------
export function raidWindow(now = new Date()) {
  // Raide: sexta 07:00 UTC até segunda 07:00 UTC
  const d = new Date(now); d.setUTCHours(7, 0, 0, 0);
  const back = (d.getUTCDay() + 2) % 7;                   // dias desde a última sexta
  d.setUTCDate(d.getUTCDate() - back);
  if (d > now) d.setUTCDate(d.getUTCDate() - 7);
  const end = new Date(d.getTime() + 3 * 864e5);
  if (now < end) return { start: d, end, live: true };
  const next = new Date(d.getTime() + 7 * 864e5);
  return { start: next, end: new Date(next.getTime() + 3 * 864e5), live: false };
}
export function gamesWindow(now = new Date()) {
  const mk = (y, m) => ({ start: new Date(Date.UTC(y, m, 22, 8)), end: new Date(Date.UTC(y, m, 28, 8)) });
  let w = mk(now.getUTCFullYear(), now.getUTCMonth());
  if (now >= w.end) w = mk(now.getUTCFullYear(), now.getUTCMonth() + 1);
  return { ...w, live: now >= w.start && now < w.end, season: `${w.start.getUTCFullYear()}-${String(w.start.getUTCMonth() + 1).padStart(2, "0")}` };
}
export function cwlWindow(now = new Date()) {
  const mk = (y, m) => ({ start: new Date(Date.UTC(y, m, 1, 8)), end: new Date(Date.UTC(y, m, 11, 8)) });
  let w = mk(now.getUTCFullYear(), now.getUTCMonth());
  if (now >= w.end) w = mk(now.getUTCFullYear(), now.getUTCMonth() + 1);
  return { ...w, live: now >= w.start && now < w.end };
}

export const left = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m}min`;
};

function calCard({ title, sub, live, start, end, tint, icon = "", extra = "", link = "", del = "" }) {
  const now = Date.now();
  const st = start ? new Date(start).getTime() : null, en = end ? new Date(end).getTime() : null;
  const status = live || (st != null && st <= now && (en == null || now < en)) ? `termina em <b class="cd" data-t="${en || ""}">${en ? left(en - now) : "—"}</b>`
    : st != null && st > now ? `começa em <b class="cd" data-t="${st}">${left(st - now)}</b>`
    : en != null && en > now ? `termina em <b class="cd" data-t="${en}">${left(en - now)}</b>` : "encerrado";
  const progress = st != null && en != null && st <= now && now < en ? Math.min(100, ((now - st) / (en - st)) * 100) : null;
  return `<div class="cal" style="--c-t:var(--${tint}-t);--c-f:var(--${tint}-f);--c-i:var(--${tint}-i)">
    <div class="cal-h">${icon}<div class="grow"><div class="cal-t">${esc(title)}</div>${sub ? `<div class="cal-s">${sub}</div>` : ""}</div>${del}</div>
    <div class="cal-st">${status}</div>
    ${progress != null ? `<div class="bar cal-bar"><i style="width:${progress}%"></i></div>` : ""}
    ${extra}${link ? `<a class="cal-link" href="${esc(link)}" target="_blank" rel="noopener">Abrir ↗</a>` : ""}
  </div>`;
}

// ---------------------------------------------------------------------------
export async function eventos(view, { clanTag, clans, me }) {
  const C = clans.find((c) => c.tag === clanTag) || clans[0];
  if (!C) { view.innerHTML = empty("Clã ainda não coletado"); return; }
  const tag = C.tag;
  let tab = sessionStorage.getItem("qg.ev.tab") || "raide";
  let raidIdx = 0, gamesSeason = null;

  view.innerHTML = spinner();
  const [raids, players, caps, avisos, seasons] = await Promise.all([
    api.raids(tag).catch(() => []), api.players({ clan: tag }).catch(() => []), api.capitalSnaps(tag).catch(() => []),
    api.avisos().catch(() => []), api.gamesSeasons().catch(() => []),
  ]);
  const gw = gamesWindow(), rw = raidWindow(), cw = cwlWindow();
  gamesSeason = seasons.includes(gw.season) ? gw.season : seasons[0] || gw.season;
  const lastCap = caps[caps.length - 1];

  const draw = async () => {
    const now = Date.now();
    const curRaid = raids[raidIdx];
    // os avisos automáticos (guerra, Liga, raides, jogos) só viram notificação no app, não cartão aqui
    const activeAvisos = avisos.filter((a) => TIPO[a.tipo] && (!a.ends_at || new Date(a.ends_at).getTime() > now - 36e5 * 6));

    view.innerHTML = `
    <div class="topbar"><div><h1>Eventos</h1><div class="sub">${esc(C.name)}${!clanTag && clans.length > 1 ? " · escolha o clã no seletor acima" : ""} · raides, capital, jogos do clã e avisos</div></div></div>
    <div class="stack">
      <div class="cal-grid">
        ${calCard({ title: "Raide de fim de semana", sub: rw.live && raids[0]?.state === "ongoing" ? `${n0(raids[0].total_attacks)} ataques · ${n0(raids[0].capital_total_loot)} de ouro` : "sexta a segunda", live: rw.live, start: rw.start, end: rw.end, tint: "lilas" })}
        ${calCard({ title: "Jogos do Clã", sub: "dia 22 a 28", live: gw.live, start: gw.start, end: gw.end, tint: "menta" })}
        ${calCard({ title: "Liga de Clãs", sub: "começo do mês · datas aproximadas", live: cw.live, start: cw.start, end: cw.end, tint: "sol" })}
        ${activeAvisos.map((a) => { const [lbl, tint] = TIPO[a.tipo] || TIPO.aviso; return calCard({
          title: a.titulo, sub: `<span class="type" style="--c:var(--${tint}-f)">${lbl}</span>${a.descricao ? ` ${esc(a.descricao)}` : ""}`,
          start: a.starts_at, end: a.ends_at, tint, link: a.link || "",
          del: me.admin ? `<button class="icon-btn sm" data-delaviso="${esc(a.id)}" title="Apagar aviso" aria-label="Apagar aviso">×</button>` : "" }); }).join("")}
      </div>
      ${me.admin ? `<details class="card paste">
        <summary><b>Publicar aviso</b><span class="muted"> · evento do jogo, promoção ou item grátis da loja</span></summary>
        <form id="af" class="stack">
          <div class="grid g2" style="gap:12px">
            <div class="field"><label for="at">Título</label><input class="input" id="at" required placeholder="Ex.: Portais do Pânico"></div>
            <div class="field"><label for="ak">Tipo</label><select class="select" id="ak"><option value="evento">Evento do jogo</option><option value="loja">Promoção na loja</option><option value="gratis">Item grátis</option><option value="aviso">Aviso do clã</option></select></div>
          </div>
          <div class="field"><label for="ad">Descrição</label><input class="input" id="ad" placeholder="Opcional"></div>
          <div class="grid g2" style="gap:12px">
            <div class="field"><label for="ae">Termina em</label><input class="input" id="ae" type="datetime-local"></div>
            <div class="field"><label for="al">Link</label><input class="input" id="al" type="url" placeholder="https://store.supercell.com/pt/clashofclans"></div>
          </div>
          <button class="btn primary" type="submit" style="justify-self:start">Publicar</button>
        </form>
      </details>` : ""}
      <div class="seg" id="evtabs">
        <button data-t="raide" class="${tab === "raide" ? "on" : ""}">Raides</button>
        <button data-t="capital" class="${tab === "capital" ? "on" : ""}">Capital</button>
        <button data-t="jogos" class="${tab === "jogos" ? "on" : ""}">Jogos do Clã</button>
      </div>
      <div id="evbody">${spinner()}</div>
    </div>`;

    view.querySelectorAll("#evtabs button").forEach((b) => b.addEventListener("click", () => {
      tab = b.dataset.t; try { sessionStorage.setItem("qg.ev.tab", tab); } catch { /* */ }
      view.querySelectorAll("#evtabs button").forEach((x) => x.classList.toggle("on", x === b));
      body();
    }));
    view.querySelector("#af")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ends = view.querySelector("#ae").value;
      try {
        const a = await api.addAviso({ titulo: view.querySelector("#at").value.trim(), tipo: view.querySelector("#ak").value,
          descricao: view.querySelector("#ad").value.trim() || null, link: view.querySelector("#al").value.trim() || null,
          ends_at: ends ? new Date(ends).toISOString() : null });
        avisos.unshift(a); toast("Aviso publicado"); draw();
      } catch (err) { toast("Erro: " + err.message); }
    });
    view.querySelectorAll("[data-delaviso]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "?"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "×"; }, 3000); return; }
      await api.deleteAviso(b.dataset.delaviso);
      avisos.splice(avisos.findIndex((x) => x.id === b.dataset.delaviso), 1); toast("Aviso apagado"); draw();
    }));

    const body = async () => {
      const host = view.querySelector("#evbody");
      host.innerHTML = spinner();
      if (tab === "raide") return raidTab(host, raids, raidIdx, players, (i) => { raidIdx = i; body(); });
      if (tab === "capital") return capitalTab(host, caps, lastCap);
      return gamesTab(host, tag, seasons, gamesSeason, gw, players, (s) => { gamesSeason = s; body(); });
    };
    body();
  };
  await draw();

  // contagens regressivas ao vivo
  const timer = setInterval(() => {
    if (!document.body.contains(view) || !view.querySelector(".cal-grid")) { clearInterval(timer); return; }
    view.querySelectorAll(".cd[data-t]").forEach((el) => { const t = +el.dataset.t; if (t) el.textContent = left(t - Date.now()); });
  }, 30000);
}

// ---------------------------------------------------------------------------
// Raides
// ---------------------------------------------------------------------------
async function raidTab(host, raids, idx, players, pick) {
  if (!raids.length) { host.innerHTML = `<div class="card">${empty("Nenhum raide registrado ainda", " O próximo raide aparece aqui assim que começar.")}</div>`; return; }
  const r = raids[idx];
  const members = await api.raidMembers(r.clan_tag, r.start_time).catch(() => []);
  const live = r.state === "ongoing";
  const byTag = new Map(members.map((m) => [m.player_tag, m]));
  const roster = players.map((p) => {
    const m = byTag.get(p.tag);
    return { tag: p.tag, name: p.name, th: p.th_level, attacks: m?.attacks || 0, limit: m?.attack_limit || 5, bonus: m?.bonus_limit || 0, looted: m?.looted || 0, joined: !!m };
  });
  // quem atacou e saiu do clã também aparece
  for (const m of members) if (!players.some((p) => p.tag === m.player_tag)) roster.push({ tag: m.player_tag, name: m.name, th: null, attacks: m.attacks, limit: m.attack_limit, bonus: m.bonus_limit, looted: m.looted, joined: true, left: true });
  roster.sort((a, b) => b.looted - a.looted || b.attacks - a.attacks);
  const notYet = roster.filter((x) => !x.joined && !x.left);
  const remaining = roster.filter((x) => !x.left).reduce((a, x) => a + Math.max(0, x.limit + x.bonus - x.attacks), 0);
  const used = members.reduce((a, m) => a + m.attacks, 0);
  const destroyed = (r.attack_log || []).reduce((a, l) => a + (l.destroyed || 0), 0);
  const medals = (r.offensive_reward || 0) + (r.defensive_reward || 0);
  const label = (x) => `${date(x.start_time, { day: "2-digit", month: "short" })}${x.state === "ongoing" ? " · agora" : ""}`;

  host.innerHTML = `
  <div class="stack">
    <div class="filters" style="margin:0">
      <select class="select" id="rsel">${raids.map((x, i) => `<option value="${i}" ${i === idx ? "selected" : ""}>Raide de ${label(x)}</option>`).join("")}</select>
      <span class="${live ? "res live" : "muted"}" style="font-size:13px">${live ? `Em andamento · termina em ${left(new Date(r.end_time) - Date.now())}` : `Encerrado em ${dateTime(r.end_time)}`}</span>
    </div>
    <div class="kpis">
      ${kpi("Ouro da capital", n0(r.capital_total_loot), `${n0(members.length)} jogadores atacaram`)}
      ${kpi("Ataques", n0(used), live ? `${n0(remaining)} ainda disponíveis` : "no fim de semana")}
      ${kpi("Distritos destruídos", n0(r.districts_destroyed ?? destroyed), `${n0(r.raids_completed)} capitais completas`)}
      ${kpi(live ? "Faltam atacar" : "Medalhas do raide", live ? n0(notYet.length) : n0(medals), live ? "jogadores sem nenhum ataque" : `${n0(r.offensive_reward)} ataque + ${n0(r.defensive_reward)} defesa`)}
    </div>
    ${live && notYet.length ? `<div class="card">
      <div class="card-h"><h3>Ainda não atacaram</h3><span class="hint">${notYet.length} de ${players.length} membros</span></div>
      <div class="chips">${notYet.map((x) => `<a class="chip" href="#/jogador/${encodeURIComponent(x.tag)}">${esc(x.name)} <span class="muted">CV${x.th ?? "?"}</span></a>`).join("")}</div>
    </div>` : ""}
    <div class="card">
      <div class="card-h"><h3>Ataques por jogador</h3><span class="hint">5 ataques + 1 bônus por raide</span></div>
      <div class="table-wrap"><table>
        <thead><tr><th class="sticky-col">Jogador</th><th class="r">Ataques</th><th>Uso</th><th class="r">Ouro</th><th class="r">Média</th></tr></thead>
        <tbody>${roster.map((x) => {
          const cap = x.limit + x.bonus;
          return `<tr class="click" data-href="#/jogador/${encodeURIComponent(x.tag)}">
            <td class="sticky-col"><span class="pname">${esc(x.name)}</span> ${x.th ? th(x.th) : x.left ? `<span class="tag">saiu</span>` : ""}</td>
            <td class="r"><b>${x.attacks}</b><span class="muted">/${cap}</span></td>
            <td style="min-width:110px"><div class="dots">${Array.from({ length: Math.max(cap, 5) + (x.bonus ? 0 : 1) }, (_, i) =>
              `<i class="${i < x.attacks ? "on" : i >= 5 ? "bonus" : ""}"></i>`).join("")}</div></td>
            <td class="r">${n0(x.looted)}</td><td class="r muted">${x.attacks ? n0(x.looted / x.attacks) : "—"}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
      <div class="muted" style="font-size:12px;margin-top:10px">Bolinha tracejada = ataque bônus (liberado ao destruir um distrito no último ataque).</div>
    </div>
    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Capitais atacadas</h3><span class="hint">${(r.attack_log || []).length} clãs</span></div>
        ${(r.attack_log || []).length ? `<div class="list">${r.attack_log.map((l, i) => `
          <details class="raid-l">
            <summary class="row"><span class="medal">${i + 1}</span>
              <div class="grow"><div class="title">${esc(l.name || l.tag)}</div><div class="sub">${n0(l.attacks)} ataques · nível ${n0(l.level)}</div></div>
              <span class="${l.destroyed >= l.districts ? "good-txt" : "res live"}">${n0(l.destroyed)}/${n0(l.districts)}</span></summary>
            <div class="raid-d">${(l.detail || []).map((d) => `<div class="w-row"><span class="w-l" style="width:auto">${esc(dist(d.name))}</span>
              <div class="bar"><i style="width:${d.pct || 0}%;${d.pct >= 100 ? "background:var(--menta-f)" : ""}"></i></div><span class="num">${d.pct ?? 0}%</span></div>`).join("")}</div>
          </details>`).join("")}</div>` : empty("Nenhum ataque ainda")}
      </div>
      <div class="card">
        <div class="card-h"><h3>Raides anteriores</h3></div>
        <div class="list">${raids.map((x, i) => `<a class="row ${i === idx ? "sel" : ""}" href="javascript:void 0" data-ri="${i}">
          <div class="grow"><div class="title">${label(x)}</div><div class="sub">${n0(x.total_attacks)} ataques · ${n0(x.raids_completed)} capitais</div></div>
          <div style="text-align:right"><div class="score num">${n0(x.capital_total_loot)}</div><div class="tag">${x.state === "ongoing" ? "em andamento" : `${n0((x.offensive_reward || 0) + (x.defensive_reward || 0))} medalhas`}</div></div>
        </a>`).join("")}</div>
      </div>
    </div>
  </div>`;
  host.querySelector("#rsel").addEventListener("change", (e) => pick(+e.target.value));
  host.querySelectorAll("[data-ri]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); pick(+a.dataset.ri); }));
  host.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
}

// ---------------------------------------------------------------------------
// Capital
// ---------------------------------------------------------------------------
function capitalTab(host, caps, last) {
  if (!last) { host.innerHTML = `<div class="card">${empty("Sem dados da capital ainda", " A primeira foto aparece na próxima atualização.")}</div>`; return; }
  const first = caps[0];
  const firstLv = new Map((first.districts || []).map((d) => [d.name, d.level]));
  const ago30 = caps.find((c) => new Date(c.snap_date) >= new Date(Date.now() - 30 * 864e5)) || first;
  const ds = (last.districts || []).slice().sort((a, b) => (a.name === "Capital Peak" ? -1 : b.name === "Capital Peak" ? 1 : b.level - a.level));
  const maxOf = (n) => (n === "Capital Peak" ? 10 : 5);
  host.innerHTML = `
  <div class="stack">
    <div class="kpis">
      ${kpi("Pico da Capital", `nível ${n0(last.capital_hall)}`, `máximo 10`)}
      ${kpi("Pontos da capital", n0(last.points), `${last.points - ago30.points >= 0 ? "+" : ""}${n0(last.points - ago30.points)} em 30 dias`)}
      ${kpi("Liga da capital", esc(last.league || "—"), "")}
      ${kpi("Distritos no máximo", `${ds.filter((d) => d.level >= maxOf(d.name)).length}/${ds.length}`, "Pico 10 · distritos 5")}
    </div>
    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3>Distritos</h3><span class="hint">desde ${date(first.snap_date, { day: "2-digit", month: "short" })}</span></div>
        <div class="prog">${ds.map((d) => {
          const up = d.level - (firstLv.get(d.name) ?? d.level);
          return `<div class="prog-row"><span>${esc(dist(d.name))}${up > 0 ? ` <span class="good-txt">+${up}</span>` : ""}</span>
            <div class="bar"><i style="width:${(d.level / maxOf(d.name)) * 100}%;${d.level >= maxOf(d.name) ? "background:var(--menta-f)" : ""}"></i></div>
            <span class="num" style="text-align:right">${d.level}<span class="muted">/${maxOf(d.name)}</span></span></div>`;
        }).join("")}</div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Pontos da capital</h3><span class="hint">uma foto por dia</span></div>
        <div id="capchart"></div>
      </div>
    </div>
  </div>`;
  const host2 = host.querySelector("#capchart");
  if (caps.length < 2) host2.innerHTML = empty("A linha aparece depois de 2 dias de coleta");
  else lineChart(host2, caps.map((c) => ({ x: c.snap_date + "T12:00:00", y: c.points, tip: `<b>${new Date(c.snap_date + "T12:00:00").toLocaleDateString("pt-BR")}</b><br>${n0(c.points)} pontos · pico ${c.capital_hall}` })), { fmt: (v) => n0(v) });
}

// ---------------------------------------------------------------------------
// Jogos do clã
// ---------------------------------------------------------------------------
async function gamesTab(host, tag, seasons, season, gw, players, pick) {
  const list = await api.gamesPoints(season, tag).catch(() => []);
  const mesLabel = (s) => { const [y, m] = s.split("-").map(Number); return new Date(y, m - 1, 15).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };
  const rows = list.map((g) => ({ ...g, pts: Math.max(0, Number(g.current_value) - Number(g.start_value)) })).sort((a, b) => b.pts - a.pts);
  const total = rows.reduce((a, r) => a + r.pts, 0);
  const done = rows.filter((r) => r.pts >= GAMES_CAP).length, zero = rows.filter((r) => r.pts === 0).length;
  const late = rows.some((r) => r.late_start);
  const isCur = season === gw.season;
  const opts = [...new Set([gw.season, ...seasons])].sort().reverse();
  host.innerHTML = `
  <div class="stack">
    <div class="filters" style="margin:0">
      <select class="select" id="gsel">${opts.map((s) => `<option value="${s}" ${s === season ? "selected" : ""}>Jogos de ${mesLabel(s)}</option>`).join("")}</select>
      <span class="${isCur && gw.live ? "res live" : "muted"}" style="font-size:13px">${isCur ? (gw.live ? `Em andamento · termina em ${left(gw.end - Date.now())}` : gw.start > Date.now() ? `Começa em ${left(gw.start - Date.now())}` : "Encerrado") : "Encerrado"}</span>
    </div>
    ${rows.length ? `
    <div class="kpis">
      ${kpi("Pontos do clã", n0(total), `${rows.length} jogadores`)}
      ${kpi("Média por jogador", n0(total / rows.length), "")}
      ${kpi("No máximo", n0(done), `${n0(GAMES_CAP)} pontos`)}
      ${kpi("Sem pontos", n0(zero), "ainda não jogaram")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Ranking</h3><span class="hint">máximo ${n0(GAMES_CAP)} por jogador</span></div>
      <div class="games">${rows.map((r, i) => `
        <a class="g-row" href="#/jogador/${encodeURIComponent(r.player_tag)}">
          <span class="${i < 3 && r.pts ? `medal m${i + 1}` : "muted num"}" style="${i < 3 && r.pts ? "" : "width:24px;text-align:center"}">${i + 1}</span>
          <span class="pname g-n">${esc(r.name)}</span>
          <div class="bar"><i style="width:${Math.min(100, (r.pts / GAMES_CAP) * 100)}%;${r.pts >= GAMES_CAP ? "background:var(--menta-f)" : ""}"></i></div>
          <span class="num g-p ${r.pts >= GAMES_CAP ? "good-txt" : r.pts === 0 ? "bad-txt" : ""}">${n0(r.pts)}</span>
        </a>`).join("")}</div>
      ${late ? `<div class="muted" style="font-size:12px;margin-top:10px">Esta edição começou antes da primeira coleta: os pontos contam a partir de quando o app começou a acompanhar. A partir da próxima, conta tudo.</div>` : ""}
    </div>` : `<div class="card">${empty("Sem pontos registrados nesta edição", " Os pontos aparecem quando os jogos começam (dia 22). O app guarda o total de cada jogador logo antes do início.")}</div>`}
  </div>`;
  host.querySelector("#gsel").addEventListener("change", (e) => pick(e.target.value));
}

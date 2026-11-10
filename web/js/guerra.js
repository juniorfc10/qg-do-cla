// Plano de guerra (estilo War Planner do ClashOS): atribuição de alvos Espelho/Hit-Down, contagem regressiva,
// placar, ataques restantes, alvos prioritários, atribuições-chave, alertas críticos e o resumo pós-guerra (debrief).
import { api } from "./api.js";
import { esc, n0, pct, th, starsHtml, empty, toast, dateTime, typeChip, result, dur } from "./ui.js";

const LIVE = ["preparation", "inWar"];
const kpi = (label, value, foot = "") => `<div class="kpi"><div class="label">${esc(label)}</div><div class="value num">${value}</div><div class="foot">${esc(foot)}</div></div>`;

const left = (ms) => {
  if (ms <= 0) return "encerrado";
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${h}h ${String(m).padStart(2, "0")}m ${String(ss).padStart(2, "0")}s`;
};
async function copy(text, msg = "Copiado! É só colar no grupo.") {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); toast(msg); }
}

/** Distribui os alvos. Espelho: cada um no seu número. Hit-Down: do topo para baixo, cada atacante pega a base
 *  mais forte ainda livre com CV igual ou menor que o dele (se não houver, a mais forte que sobrou). */
export function autoAssign(ours, opp, strategy) {
  const o = ours.slice().sort((a, b) => a.map_position - b.map_position);
  const t = opp.slice().sort((a, b) => a.map_position - b.map_position);
  const out = {};
  if (strategy === "mirror") {
    o.forEach((m, i) => { if (t[i]) out[m.player_tag] = t[i].player_tag; });
    return out;
  }
  const free = new Set(t.map((x) => x.player_tag));
  for (const m of o) {
    const pick = t.find((x) => free.has(x.player_tag) && (x.th_level || 0) <= (m.th_level || 0)) || t.find((x) => free.has(x.player_tag));
    if (!pick) break;
    out[m.player_tag] = pick.player_tag;
    free.delete(pick.player_tag);
  }
  return out;
}

/** Estado da guerra: melhor resultado em cada base inimiga, ataques restantes, estrelas novas por ataque. */
export function warState(war, members, attacks) {
  const ours = members.filter((m) => m.side === "clan").sort((a, b) => a.map_position - b.map_position);
  const opp = members.filter((m) => m.side === "opponent").sort((a, b) => a.map_position - b.map_position);
  const best = new Map(), byAtt = new Map(), fresh = new Map();
  for (const a of attacks.filter((x) => x.side === "clan").sort((x, y) => x.attack_order - y.attack_order)) {
    const prev = best.get(a.defender_tag) || { stars: 0, destruction: 0 };
    fresh.set(`${a.attacker_tag}|${a.attack_order}`, Math.max(0, a.stars - prev.stars));
    if (a.stars > prev.stars || (a.stars === prev.stars && +a.destruction > +prev.destruction)) best.set(a.defender_tag, { stars: a.stars, destruction: +a.destruction, by: a.attacker_tag });
    if (!byAtt.has(a.attacker_tag)) byAtt.set(a.attacker_tag, []);
    byAtt.get(a.attacker_tag).push(a);
  }
  const apm = war.attacks_per_member || 1;
  const leftOf = (m) => Math.max(0, apm - (byAtt.get(m.player_tag)?.length ?? m.attacks_used ?? 0));
  return { ours, opp, best, byAtt, fresh, apm, leftOf, remaining: ours.reduce((s, m) => s + leftOf(m), 0) };
}

// ---------------------------------------------------------------------------
// Tela: plano da guerra atual
// ---------------------------------------------------------------------------
let timer = null;
export async function planoGuerra(view, { clanTag, clans, me, params = [] }) {
  clearInterval(timer);
  let wid = params[0] || null;
  if (!wid) {
    const ws = await api.wars({ clan: clanTag, limit: 12 });
    const live = ws.filter((w) => LIVE.includes(w.state));
    if (live.length > 1 && !clanTag) {
      view.innerHTML = `<div class="stack"><div class="topbar"><div><h1>Plano de guerra</h1><div class="sub">Escolha a guerra</div></div></div>
        <div class="card list">${live.map((w) => `<a class="row" href="#/plano-guerra/${encodeURIComponent(w.id)}"><div class="grow"><div class="title">${esc(w.clan_name)} vs ${esc(w.opponent_name)}</div><div class="sub">${typeChip(w.war_type)} · ${w.state === "preparation" ? "preparação" : "em batalha"}</div></div><span>→</span></a>`).join("")}</div></div>`;
      return;
    }
    wid = live[0]?.id;
    if (!wid) {
      const last = ws.find((w) => w.state === "warEnded");
      view.innerHTML = `<div class="stack"><div class="topbar"><div><h1>Plano de guerra</h1><div class="sub">Atribuição de alvos, alertas e placar ao vivo</div></div></div>
        <div class="card">${empty("Nenhuma guerra rolando agora", " Quando a próxima guerra entrar em preparação (o coletor confere a cada 20–60 min), o plano aparece aqui.")}
        ${last ? `<div style="text-align:center;margin-top:10px"><a class="btn" href="#/debrief/${encodeURIComponent(last.id)}">Ver o resumo da última guerra (vs ${esc(last.opponent_name)})</a></div>` : ""}</div></div>`;
      return;
    }
  }
  const [{ war, members, attacks }, saved, mine] = await Promise.all([api.war(wid), api.warPlan?.(wid).catch(() => null),
    me?.tag ? api.player(me.tag).catch(() => null) : null]);
  if (!war) { view.innerHTML = empty("Guerra não encontrada"); return; }
  const st = warState(war, members, attacks);
  const oppBy = new Map(st.opp.map((m) => [m.player_tag, m]));
  const oursBy = new Map(st.ours.map((m) => [m.player_tag, m]));
  let strategy = saved?.strategy || (war.war_type === "cwl" ? "mirror" : "hitdown");
  let plan = saved?.assignments && Object.keys(saved.assignments).length ? { ...saved.assignments } : autoAssign(st.ours, st.opp, strategy);
  let notes = saved?.notes || "";
  const canEdit = !!me?.admin || ["leader", "coLeader"].includes(mine?.role);
  let dirty = false;

  const alerts = () => {
    const out = [];
    const endMs = new Date(war.end_time) - Date.now();
    const hoursLeft = endMs / 36e5;
    if (war.state === "preparation") {
      const none = st.ours.filter((m) => !plan[m.player_tag]);
      if (none.length) out.push(["warn", `${none.length} jogador(es) sem alvo definido: ${none.map((m) => m.name).join(", ")}`]);
    }
    for (const m of st.ours) {
      const tgt = plan[m.player_tag] && oppBy.get(plan[m.player_tag]);
      if (!tgt) continue;
      const b = st.best.get(tgt.player_tag);
      if (st.leftOf(m) > 0 && b?.stars === 3 && b.by !== m.player_tag) out.push(["warn", `${m.name}: o alvo #${tgt.map_position} já caiu com 3★ — escolha outro`]);
      if ((tgt.th_level || 0) - (m.th_level || 0) >= 2) out.push(["info", `${m.name} (CV${m.th_level}) está no #${tgt.map_position} (CV${tgt.th_level}) — alvo pesado`]);
    }
    if (war.state === "inWar") {
      const pend = st.ours.filter((m) => st.leftOf(m) > 0);
      if (pend.length && hoursLeft < 3) out.unshift(["bad", `Faltam ${left(endMs)} e ${pend.length} ainda não atacaram: ${pend.map((m) => m.name).join(", ")}`]);
      const open = st.opp.filter((o) => (st.best.get(o.player_tag)?.stars || 0) < 3);
      const able = (o) => st.ours.some((m) => st.leftOf(m) > 0 && (m.th_level || 0) >= (o.th_level || 0));
      const orphan = open.filter((o) => !able(o));
      if (orphan.length && st.remaining) out.push(["info", `Ninguém com ataque sobrando tem CV para 3★ em: ${orphan.slice(0, 6).map((o) => `#${o.map_position}`).join(", ")}`]);
    }
    return out;
  };

  const priority = () => st.opp.filter((o) => (st.best.get(o.player_tag)?.stars || 0) < 3)
    .map((o) => {
      const b = st.best.get(o.player_tag);
      const who = st.ours.filter((m) => st.leftOf(m) > 0 && (m.th_level || 0) >= (o.th_level || 0))
        .sort((x, y) => (x.th_level || 0) - (y.th_level || 0) || y.map_position - x.map_position)[0];
      return { o, b, who, gain: 3 - (b?.stars || 0) };
    }).sort((x, y) => y.gain - x.gain || x.o.map_position - y.o.map_position).slice(0, 8);

  const planText = () => {
    const lines = st.ours.map((m) => { const t = oppBy.get(plan[m.player_tag]); return `${m.map_position}. ${m.name} → ${t ? `#${t.map_position} (CV${t.th_level})` : "livre"}`; });
    return `⚔️ *Plano de guerra* — ${war.clan_name} vs ${war.opponent_name}\nEstratégia: ${strategy === "mirror" ? "Espelho" : "Hit-Down"}\n\n${lines.join("\n")}${notes ? `\n\n📝 ${notes}` : ""}\n\nBora pra cima! 🔥`;
  };

  const draw = () => {
    clearInterval(timer);
    const target = war.state === "preparation" ? war.start_time : war.end_time;
    const al = alerts(), pr = priority();
    view.innerHTML = `
    <div class="stack">
      <div class="topbar"><div><h1>Plano de guerra</h1><div class="sub">${typeChip(war.war_type)} ${esc(war.clan_name)} vs ${esc(war.opponent_name)} · ${war.team_size}×${war.team_size}${war.cwl_round ? ` · CWL rodada ${war.cwl_round}` : ""}</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm ghost" href="#/guerra/${encodeURIComponent(war.id)}">Detalhes</a><button class="btn sm" id="wpp">Copiar p/ WhatsApp</button></div></div>
      <div class="kpis">
        ${kpi(war.state === "preparation" ? "Batalha começa em" : war.state === "inWar" ? "Termina em" : "Guerra", `<span id="cd">${LIVE.includes(war.state) ? left(new Date(target) - Date.now()) : "encerrada"}</span>`, dateTime(target))}
        ${kpi("Placar", `${n0(war.clan_stars)} × ${n0(war.opponent_stars)} <span style="color:var(--estrela)">★</span>`, `${pct(war.clan_destruction, 1)} × ${pct(war.opponent_destruction, 1)}`)}
        ${kpi("Ataques restantes", n0(st.remaining), `de ${st.ours.length * st.apm}`)}
        ${kpi("Bases sem 3★", n0(st.opp.filter((o) => (st.best.get(o.player_tag)?.stars || 0) < 3).length), `de ${st.opp.length}`)}
      </div>
      ${al.length ? `<div class="card"><div class="card-h"><h3>Alertas críticos</h3><span class="hint">${al.length}</span></div>
        <div class="alerts">${al.map(([k, t]) => `<div class="alert ${k}">${k === "bad" ? "🚨" : k === "warn" ? "⚠️" : "ℹ️"} ${esc(t)}</div>`).join("")}</div></div>` : ""}
      <div class="grid g2" style="align-items:start">
        <div class="card">
          <div class="card-h"><h3>Alvos prioritários</h3><span class="hint">onde ainda dá estrela</span></div>
          ${pr.length ? `<div class="list">${pr.map(({ o, b, who }) => `<div class="row"><span class="prio-n num">#${o.map_position}</span>
            <div class="grow"><div class="title">${esc(o.name)} ${th(o.th_level)}</div><div class="sub">${b ? `melhor até agora: ${starsHtml(b.stars)} ${pct(b.destruction)}` : "ainda não atacada"}</div></div>
            <div style="text-align:right;font-size:12.5px">${who ? `sugestão: <b>${esc(who.name)}</b> ${th(who.th_level)}` : `<span class="muted">sem atacante livre</span>`}</div></div>`).join("")}</div>`
            : `<div class="good-txt">Todas as bases já caíram com 3★!</div>`}
        </div>
        <div class="card">
          <div class="card-h"><h3>Atribuições-chave</h3><span class="hint">topo do mapa</span></div>
          <div class="list">${st.opp.slice(0, 5).map((o) => {
            const who = st.ours.find((m) => plan[m.player_tag] === o.player_tag);
            const b = st.best.get(o.player_tag);
            return `<div class="row"><span class="prio-n num">#${o.map_position}</span><div class="grow"><div class="title">${esc(o.name)} ${th(o.th_level)}</div>
              <div class="sub">${who ? `${esc(who.name)} ${th(who.th_level)}` : "sem atacante"}</div></div>${b ? `${starsHtml(b.stars)}` : ""}</div>`;
          }).join("")}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Atribuição de alvos</h3>
          <div class="seg" id="strat">${[["mirror", "Espelho"], ["hitdown", "Hit-Down"]].map(([k, l]) => `<button data-s="${k}" class="${k === strategy ? "on" : ""}" ${canEdit ? "" : "disabled"}>${l}</button>`).join("")}</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>#</th><th class="sticky-col">Nosso jogador</th><th>Alvo</th><th>Ataques</th></tr></thead>
          <tbody>${st.ours.map((m) => {
            const t = oppBy.get(plan[m.player_tag]);
            const done = (st.byAtt.get(m.player_tag) || []).sort((x, y) => x.attack_order - y.attack_order);
            return `<tr><td class="muted">${m.map_position}</td><td class="sticky-col"><span class="pname">${esc(m.name)}</span> ${th(m.th_level)}</td>
              <td>${canEdit ? `<select class="select sm" data-p="${esc(m.player_tag)}"><option value="">— livre —</option>${st.opp.map((o) => `<option value="${esc(o.player_tag)}" ${plan[m.player_tag] === o.player_tag ? "selected" : ""}>#${o.map_position} · CV${o.th_level} · ${esc(o.name)}</option>`).join("")}</select>`
                : t ? `#${t.map_position} ${th(t.th_level)} <span class="muted">${esc(t.name)}</span>` : `<span class="muted">livre</span>`}</td>
              <td>${done.map((a) => `<span style="white-space:nowrap">${starsHtml(a.stars)} <span class="muted num" style="font-size:12px">#${a.defender_pos}${a.defender_tag === plan[m.player_tag] ? "" : " ⤳"}</span></span>`).join(" ") || (st.leftOf(m) ? `<span class="muted">${st.leftOf(m)} restante(s)</span>` : "")}</td></tr>`;
          }).join("")}</tbody></table></div>
        ${canEdit ? `<div class="field" style="margin-top:10px"><label>Recado para o clã</label><input class="input" id="notes" value="${esc(notes)}" placeholder="ex.: 2º ataque só depois das 18h, limpeza no topo"></div>
          <div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" id="savep">Salvar plano</button><button class="btn ghost" id="reset">Redistribuir (${strategy === "mirror" ? "Espelho" : "Hit-Down"})</button></div>`
          : `<div class="muted" style="font-size:12px;margin-top:10px">${notes ? `📝 ${esc(notes)} · ` : ""}Só líderes e colíderes mudam o plano. ⤳ = atacou fora do alvo combinado.</div>`}
      </div>
    </div>`;
    if (LIVE.includes(war.state)) timer = setInterval(() => {
      const el = document.getElementById("cd");
      if (!el) { clearInterval(timer); return; }
      el.textContent = left(new Date(target) - Date.now());
    }, 1000);
    view.querySelector("#wpp").addEventListener("click", () => copy(planText()));
    if (!canEdit) return;
    view.querySelectorAll("#strat button").forEach((b) => b.addEventListener("click", () => {
      strategy = b.dataset.s; plan = autoAssign(st.ours, st.opp, strategy); dirty = true; draw();
    }));
    view.querySelector("#reset").addEventListener("click", () => { plan = autoAssign(st.ours, st.opp, strategy); dirty = true; draw(); });
    view.querySelectorAll("select[data-p]").forEach((s) => s.addEventListener("change", () => { if (s.value) plan[s.dataset.p] = s.value; else delete plan[s.dataset.p]; dirty = true; draw(); }));
    view.querySelector("#notes").addEventListener("change", (e) => { notes = e.target.value; dirty = true; });
    view.querySelector("#savep").addEventListener("click", async () => {
      notes = view.querySelector("#notes").value;
      try { await api.saveWarPlan(war.id, { strategy, assignments: plan, notes }); dirty = false; toast("Plano salvo — todos já veem"); }
      catch (e) { toast("Não salvou: " + e.message); }
    });
  };
  draw();
}

// ---------------------------------------------------------------------------
// Tela: resumo pós-guerra (debrief)
// ---------------------------------------------------------------------------
export async function debrief(view, { params: [id] }) {
  clearInterval(timer);
  const [{ war, members, attacks }, saved] = await Promise.all([api.war(id), api.warPlan?.(id).catch(() => null)]);
  if (!war) { view.innerHTML = empty("Guerra não encontrada"); return; }
  const st = warState(war, members, attacks);
  const plan = saved?.assignments || null;
  const rows = st.ours.map((m) => {
    const list = (st.byAtt.get(m.player_tag) || []).sort((a, b) => a.attack_order - b.attack_order);
    const newStars = list.reduce((s, a) => s + (st.fresh.get(`${a.attacker_tag}|${a.attack_order}`) || 0), 0);
    const followed = plan?.[m.player_tag] ? list.some((a) => a.defender_tag === plan[m.player_tag]) : null;
    const defs = attacks.filter((a) => a.side === "opponent" && a.defender_tag === m.player_tag);
    return { m, list, used: list.length, missed: war.state === "warEnded" ? Math.max(0, st.apm - list.length) : 0,
      stars: list.reduce((s, a) => s + a.stars, 0), newStars, destr: list.length ? list.reduce((s, a) => s + +a.destruction, 0) / list.length : null,
      time: list.length ? list.reduce((s, a) => s + (a.duration || 0), 0) / list.length : null, followed,
      defWorst: defs.reduce((x, a) => Math.max(x, a.stars), 0), defN: defs.length };
  });
  const mvp = rows.slice().sort((a, b) => b.newStars - a.newStars || b.stars - a.stars || (b.destr || 0) - (a.destr || 0))[0];
  const triples = rows.flatMap((r) => r.list).filter((a) => a.stars === 3).length;
  const total = rows.reduce((s, r) => s + r.used, 0);
  const missed = rows.filter((r) => r.missed);
  const holders = rows.filter((r) => r.defN && r.defWorst < 3);

  const text = () => {
    const res = { win: "VITÓRIA 🏆", lose: "derrota 😤", tie: "empate 🤝" }[war.result] || "em andamento";
    return `📋 *Resumo da guerra* — ${war.clan_name} vs ${war.opponent_name}\n${res} · ${war.clan_stars}★ × ${war.opponent_stars}★ · ${(+war.clan_destruction).toFixed(1)}% × ${(+war.opponent_destruction).toFixed(1)}%\n\n`
      + `⭐ MVP: ${mvp?.m.name || "—"} (${mvp?.newStars || 0} estrelas novas)\n🎯 Triplas: ${triples} de ${total} ataques\n`
      + `${holders.length ? `🛡️ Seguraram a base: ${holders.map((r) => r.m.name).join(", ")}\n` : ""}`
      + `${missed.length ? `❌ Não atacaram: ${missed.map((r) => `${r.m.name}${r.missed > 1 ? ` (${r.missed})` : ""}`).join(", ")}\n` : "✅ Todo mundo atacou!\n"}`
      + `\nPor jogador:\n${rows.map((r) => `${r.m.map_position}. ${r.m.name}: ${r.list.map((a) => `${a.stars}★ ${Math.round(a.destruction)}%`).join(" / ") || "—"}`).join("\n")}`;
  };

  view.innerHTML = `
  <div class="stack">
    <div><a class="muted" href="#/guerra/${encodeURIComponent(id)}" style="font-size:13px">← Guerra</a></div>
    <div class="topbar"><div><h1>Resumo da guerra</h1><div class="sub">${typeChip(war.war_type)} ${esc(war.clan_name)} vs ${esc(war.opponent_name)} · ${dateTime(war.start_time)}</div></div>
      <div style="display:flex;gap:8px;align-items:center">${result(war)}<button class="btn primary sm" id="wpp">Copiar p/ WhatsApp</button></div></div>
    <div class="kpis">
      ${kpi("Placar", `${n0(war.clan_stars)} × ${n0(war.opponent_stars)} <span style="color:var(--estrela)">★</span>`, `${pct(war.clan_destruction, 1)} × ${pct(war.opponent_destruction, 1)}`)}
      ${kpi("MVP", esc(mvp?.m.name || "—"), `${mvp?.newStars || 0} estrelas novas`)}
      ${kpi("Triplas", n0(triples), `de ${total} ataques`)}
      ${kpi("Ataques perdidos", n0(missed.reduce((s, r) => s + r.missed, 0)), missed.length ? `${missed.length} jogador(es)` : "ninguém faltou")}
    </div>
    <div class="card">
      <div class="card-h"><h3>Participação de cada membro</h3><span class="hint">estrelas novas = o que o ataque somou ao placar</span></div>
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th class="sticky-col">Jogador</th><th>Ataques</th><th class="r">★ novas</th><th class="r">Destr.</th><th class="r">Tempo</th>${plan ? `<th>Plano</th>` : ""}<th>Defesa</th></tr></thead>
        <tbody>${rows.map((r) => `<tr class="click" data-href="#/jogador/${encodeURIComponent(r.m.player_tag)}">
          <td class="muted">${r.m.map_position}</td><td class="sticky-col"><span class="pname">${esc(r.m.name)}</span> ${th(r.m.th_level)}</td>
          <td>${r.list.map((a) => `<span style="white-space:nowrap">${starsHtml(a.stars)} <span class="muted num" style="font-size:12px">#${a.defender_pos}</span></span>`).join(" ")}${r.missed ? ` <span class="bad-txt">${r.missed} perdido(s)</span>` : ""}</td>
          <td class="r"><b>${r.newStars}</b></td><td class="r">${pct(r.destr)}</td><td class="r">${dur(r.time)}</td>
          ${plan ? `<td>${r.followed == null ? `<span class="muted">—</span>` : r.followed ? `<span class="good-txt">seguiu</span>` : `<span class="bad-txt">fora</span>`}</td>` : ""}
          <td>${r.defN ? `${starsHtml(r.defWorst)} <span class="muted" style="font-size:12px">${r.defN}×</span>` : `<span class="good-txt">intacto</span>`}</td></tr>`).join("")}</tbody>
      </table></div>
    </div>
  </div>`;
  view.querySelector("#wpp").addEventListener("click", () => copy(text()));
  view.querySelectorAll("tr[data-href]").forEach((el) => el.addEventListener("click", () => { location.hash = el.dataset.href; }));
}

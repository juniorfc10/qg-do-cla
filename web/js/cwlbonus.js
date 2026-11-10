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
  star: ["Estrelas conquistadas", "Pontos por estrela de batalha", 0, 20, 1],
  up: ["Atacando para cima", "Pontos por nível de CV acima do seu", 0, 10, 1],
  destr: ["Destruição %", "Pontos por ataque com 100% (proporcional)", 0, 10, 1],
  miss: ["Ataque perdido", "Penalidade por ataque não usado", -30, 0, 1],
  dive: ["Ataque de mergulho", "Penalidade por nível de CV abaixo do seu (CV17 atacando CV15). Desligado por padrão", -10, 0, 1],
  mirror: ["Ataque espelhado", "Atacou o mesmo número do mapa (a rota combinada)", 0, 10, 1],
  early: ["Ataque cedo", "Atacou nas primeiras 6 horas da batalha", 0, 10, 1],
};
const ADV = ["dive", "mirror", "early"];
export const PRESETS = {
  desempenho: { nome: "Desempenho em primeiro lugar", sub: "Estrelas e destruição acima de tudo", w: { star: 10, up: 4, destr: 3, miss: -12, dive: 0, mirror: 2, early: 1 } },
  meritocracia: { nome: "Meritocracia", sub: "Equilibra desempenho, estratégia e disciplina", w: { star: 10, up: 5, destr: 2, miss: -15, dive: -3, mirror: 3, early: 2 } },
  participacao: { nome: "Participação em primeiro lugar", sub: "Premia presença e contribuição em todas as rodadas", w: { star: 6, up: 2, destr: 1, miss: -20, dive: 0, mirror: 1, early: 3 } },
};
const DEFAULT = { preset: "desempenho", w: { ...PRESETS.desempenho.w }, allAttacks: false, perfect: false, skipRecent: false };

/** Pontuação de cada jogador na temporada */
export function scoreSeason({ wars, members, attacks }, policy) {
  const w = policy.w;
  const byWar = new Map(wars.map((x) => [x.id, x]));
  const players = new Map();
  const get = (m) => {
    if (!players.has(m.player_tag)) players.set(m.player_tag, { tag: m.player_tag, name: m.name, th: m.th_level, listed: 0, attacks: 0, missed: 0, stars: 0,
      destr: 0, up: 0, upN: 0, dive: 0, mirror: 0, early: 0, earlyKnown: 0, triples: 0, rounds: {} });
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
    if (!as.length && war.state === "warEnded") { p.missed++; p.rounds[war.cwl_round] = { miss: true }; }
    for (const a of as) {
      p.attacks++; p.stars += a.stars || 0; p.destr += +a.destruction || 0;
      if (a.stars === 3) p.triples++;
      const diff = (a.defender_th || 0) - (a.attacker_th || m.th_level || 0);
      if (diff > 0) { p.up += diff; p.upN++; } else if (diff < 0) p.dive += -diff;
      if (a.defender_pos && a.attacker_pos && a.defender_pos === a.attacker_pos) p.mirror++;
      if (a.seen_at && war.start_time) { p.earlyKnown++; if (new Date(a.seen_at) - new Date(war.start_time) <= 6 * 36e5) p.early++; }
      p.rounds[war.cwl_round] = { s: a.stars, p: +a.destruction };
    }
  }
  const list = [...players.values()].map((p) => {
    const parts = [
      ["Estrelas", p.stars, w.star], ["CV acima", p.up, w.up], ["Destruição", p.destr / 100, w.destr],
      ["Perdidos", p.missed, w.miss], ["Mergulho", p.dive, w.dive], ["Espelho", p.mirror, w.mirror], ["Cedo", p.early, w.early],
    ].map(([l, q, k]) => ({ l, q, k, pts: q * k })).filter((x) => x.pts);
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
const summary = (p) => `${p.stars}★ · ${p.upN} CV acima · ${p.mirror} espelho${p.mirror === 1 ? "" : "s"} · ${p.early} cedo · ${p.triples} tripla${p.triples === 1 ? "" : "s"} · ${p.missed} perdido${p.missed === 1 ? "" : "s"}`;
const highlight = (p, list) => {
  if (p.stars === p.attacks * 3 && p.attacks >= 3) return `Nota máxima: ${p.stars}★ em todas as guerras`;
  if (p.mirror === Math.max(...list.map((x) => x.mirror))) return `Maior número de acertos no espelho (${p.mirror})`;
  if (p.up === Math.max(...list.map((x) => x.up))) return `Quem mais atacou para cima (${p.upN}×)`;
  return `${p.stars} estrelas na Liga`;
};

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copiado! É só colar no chat do clã."); }
  catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); toast("Copiado!"); }
}

const st = { season: null, skip: new Set(), sort: "score", dir: -1, showAdv: false };

export async function cwlBonus(view, { clanTag, clans, me }) {
  const tag = clanTag || clans[0]?.tag;
  const clan = clans.find((c) => c.tag === tag);
  const [seasons, saved, groups, mine] = await Promise.all([api.cwlSeasons(tag), api.bonusPolicy?.(tag).catch(() => null),
    api.cwlGroups?.(tag).catch(() => []), me?.tag ? api.player(me.tag).catch(() => null) : null]);
  const canEdit = !!me?.admin || ["leader", "coLeader"].includes(mine?.role);
  if (!st.season || !seasons.includes(st.season)) st.season = seasons[0] || null;
  let policy = { ...DEFAULT, ...(saved?.policy || {}), w: { ...DEFAULT.w, ...(saved?.policy?.w || {}) } };
  try { const loc = JSON.parse(localStorage.getItem(`qg.bonuspol.${tag}`) || "null"); if (loc && !saved) policy = { ...policy, ...loc, w: { ...policy.w, ...loc.w } }; } catch { /* */ }

  const head = `<div class="topbar"><div><h1>Bônus da Liga</h1><div class="sub">Medalhas de honra para os agraciados · modelo de pontuação do clã${clan ? ` · ${esc(clan.name)}` : ""}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${seasons.length > 1 ? `<select class="select" id="ss">${seasons.map((s) => `<option ${s === st.season ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>` : ""}
      <a class="btn sm" href="#/cwl">Liga de Clãs</a>${me?.admin ? `<a class="btn sm" href="#/bonus">Histórico de bônus</a>` : ""}</div></div>`;
  if (!st.season) { view.innerHTML = `<div class="stack">${head}<div class="card">${empty("Nenhuma Liga registrada ainda", " As guerras da Liga aparecem aqui assim que o coletor guardar a primeira rodada.")}</div></div>`; return; }

  const data = await api.cwlSeason(tag, st.season);
  const bonuses = me?.admin ? await api.bonuses({ clan: tag }).catch(() => []) : [];
  const prevSeason = (() => { const [y, m] = st.season.split("-").map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
  const gotPrev = new Set(bonuses.filter((b) => b.status === "enviado" && b.season === prevSeason).map((b) => b.player_tag));
  const group = groups.find((g) => g.season === st.season);
  const lg = normLeague(group?.league) || normLeague(clan?.war_league);
  const size = Math.max(...data.wars.map((w) => w.team_size || 15), 15);
  const wins = data.wars.filter((w) => w.state === "warEnded" && w.result === "win").length;
  const losses = data.wars.filter((w) => w.state === "warEnded" && w.result === "lose").length;
  const live = data.wars.find((w) => w.state === "inWar");
  const slots = baseSlots(lg, size) + wins;
  const per = PER_BONUS[lg] || null;
  const clanStars = data.wars.reduce((s, w) => s + (w.clan_stars || 0), 0);

  const draw = () => {
    const list = scoreSeason(data, policy);
    const elig = list.filter((p) => !p.out && !st.skip.has(p.tag) && !(policy.skipRecent && gotPrev.has(p.tag)));
    const rec = elig.slice(0, slots);
    const recSet = new Set(rec.map((p) => p.tag));
    const sorted = list.slice().sort((a, b) => {
      const k = st.sort; const x = k === "name" ? a.name.localeCompare(b.name) : (a[k] ?? -1) - (b[k] ?? -1);
      return x * st.dir;
    });
    const presetKey = Object.entries(PRESETS).find(([, v]) => Object.keys(W).every((k) => v.w[k] === policy.w[k]))?.[0] || "custom";
    const podium = [rec[1], rec[0], rec[2]].map((p, i) => p ? { p, place: [2, 1, 3][i] } : null).filter(Boolean);
    const slider = (k) => { const [l, d, mn, mx, sp] = W[k]; const v = policy.w[k]; return `<div class="wslider">
      <div class="ws-h"><b>${esc(l)}</b><span class="num ${v < 0 ? "bad-txt" : ""}">${v > 0 ? "+" : ""}${v}</span></div>
      <input type="range" min="${mn}" max="${mx}" step="${sp}" value="${v}" data-w="${k}" ${canEdit ? "" : "disabled"}><small>${esc(d)}</small></div>`; };
    const COLS = [["name", "Membro"], ["th", "CV"], ["listed", "Escalado"], ["score", "Pontuação"], ["stars", "Estrelas"], ["avgDestr", "Dest %"], ["upN", "CV acima"],
      ["mirror", "Espelho"], ["early", "Cedo"], ["missed", "Perdidos"], ["attacks", "Ataques"]];

    view.innerHTML = `<div class="stack">
      ${head}
      <div class="kpis">
        ${kpi("Total de bônus", per ? `${n0(per * slots)} medalhas` : `${slots} pacotes`, per ? `${slots} pacotes · ${per} medalhas cada` : "liga desconhecida")}
        ${kpi("Vagas de bônus", `${slots}`, `${baseSlots(lg, size)} da liga (${size}v${size}) + ${wins} vitória(s)`)}
        ${kpi("Progresso da Liga", `${wins}V · ${losses}D`, `${data.wars.length} de 7 rodadas${live ? ` · rodada ${live.cwl_round} em andamento` : ""}`)}
        ${kpi("Estrelas do clã", `${n0(clanStars)} ★`, `${ptLeague(lg)}`)}
      </div>
      <div class="card">
        <div class="card-h"><h3>Política de pontuação</h3><span class="tier tA" style="padding:0 8px">${presetKey === "custom" ? "Personalizado" : esc(PRESETS[presetKey].nome)}</span></div>
        <div class="presets">${Object.entries(PRESETS).map(([k, v]) => `<button class="preset ${k === presetKey ? "on" : ""}" data-p="${k}" ${canEdit ? "" : "disabled"}><b>${esc(v.nome)}</b><small>${esc(v.sub)}</small></button>`).join("")}</div>
        <div class="wgrid">${["star", "up", "destr", "miss"].map(slider).join("")}</div>
        <button class="linkbtn" id="adv">${st.showAdv ? "▾" : "▸"} Pesos de estratégia avançada (espelho, ataque cedo e mergulho)</button>
        ${st.showAdv ? `<div class="wgrid">${ADV.map(slider).join("")}</div>
          <div class="muted" style="font-size:12px">"Cedo" usa a hora em que o coletor viu o ataque (a cada 20–60 min). Ataques antigos, de antes desta função, ficam sem essa informação.</div>` : ""}
        <div class="sec-h"><h4>Filtros de elegibilidade</h4></div>
        <div class="wgrid">
          <label class="wcheck"><input type="checkbox" data-f="allAttacks" ${policy.allAttacks ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Exigir todos os ataques</b><small>Exclui quem perdeu algum ataque</small></span></label>
          <label class="wcheck"><input type="checkbox" data-f="perfect" ${policy.perfect ? "checked" : ""} ${canEdit ? "" : "disabled"}><span><b>Apenas ataques perfeitos</b><small>Exclui quem não fez 3★ em todos os ataques</small></span></label>
          ${me?.admin ? `<label class="wcheck"><input type="checkbox" data-f="skipRecent" ${policy.skipRecent ? "checked" : ""}><span><b>Pular quem recebeu na Liga passada</b><small>${gotPrev.size} jogador(es) receberam em ${esc(prevSeason)}</small></span></label>` : ""}
        </div>
        ${canEdit ? `<div style="margin-top:12px"><button class="btn primary sm" id="savepol">Salvar política do clã</button></div>` : `<div class="muted" style="font-size:12px;margin-top:8px">Só líderes e colíderes mudam a política.</div>`}
      </div>

      <div class="card">
        <div class="card-h"><h3>Medalhas de honra para os agraciados</h3><span class="hint">${slots} vaga(s)</span></div>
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
            ${me?.admin ? `<button class="btn" id="queue">Lançar na fila do Bônus</button>` : ""}</div>`
          : empty("Ninguém elegível", " Ninguém atacou ainda ou os filtros excluíram todo mundo.")}
      </div>

      <div class="card">
        <div class="card-h"><h3>Classificação completa</h3><span class="hint">toque no cabeçalho para ordenar</span></div>
        <div class="table-wrap"><table>
          <thead><tr>${COLS.map(([k, l]) => `<th class="sortable ${k === "name" ? "" : "r"} ${st.sort === k ? "sorted" : ""}" data-sort="${k}">${l}${st.sort === k ? (st.dir < 0 ? " ↓" : " ↑") : ""}</th>`).join("")}</tr></thead>
          <tbody>${sorted.map((p) => `<tr class="${recSet.has(p.tag) ? "me-row" : ""}">
            <td class="sticky-col"><span class="pname">${esc(p.name)}</span>${recSet.has(p.tag) ? " 🏅" : ""}${p.out ? ` <span class="muted" style="font-size:11.5px">(${esc(p.out)})</span>` : ""}${st.skip.has(p.tag) ? ` <span class="muted" style="font-size:11.5px">(pulado)</span>` : ""}</td>
            <td class="r">${th(p.th)}</td><td class="r">${p.listed}</td>
            <td class="r"><b>${p.score}</b> <button class="linkbtn" data-why="${esc(p.tag)}">?</button></td>
            <td class="r">${p.stars}★</td><td class="r">${pct(p.avgDestr, 1)}</td><td class="r">${p.upN ? `+${p.upN}` : "0"}</td>
            <td class="r">${p.mirror}</td><td class="r">${p.earlyKnown ? p.early : "—"}</td><td class="r ${p.missed ? "bad-txt" : ""}">${p.missed}</td><td class="r">${p.attacks}/${p.listed}</td></tr>`).join("")}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px;margin-top:10px">Escalado = rodadas em que foi escalado. CV acima = ataques em CV maior que o seu. Espelho = atacou o mesmo número do mapa. Cedo = atacou nas primeiras 6 horas.</div>
      </div>
    </div>`;

    view.querySelector("#ss")?.addEventListener("change", (e) => { st.season = e.target.value; st.skip.clear(); cwlBonus(view, { clanTag, clans, me }); });
    view.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { policy.w = { ...PRESETS[b.dataset.p].w }; policy.preset = b.dataset.p; draw(); }));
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
      try { localStorage.setItem(`qg.bonuspol.${tag}`, JSON.stringify(policy)); } catch { /* */ }
      try { await api.saveBonusPolicy(tag, policy); toast("Política salva para o clã"); } catch (e) { toast("Salvo só neste aparelho (" + e.message + ")"); }
    });
    view.querySelector("#copy")?.addEventListener("click", () => copy(
      `🏅 *Bônus da Liga ${st.season}* — ${clan?.name || ""}\n${per ? `${slots} pacotes de ${per} medalhas` : `${slots} vagas`} · política: ${presetKey === "custom" ? "personalizada" : PRESETS[presetKey].nome}\n\n`
      + rec.map((p, i) => `${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${p.name} — ${p.score} pts (${p.stars}★, ${p.attacks}/${p.listed} ataques)`).join("\n")
      + `\n\nParabéns, guerreiros! ⚔️🔥`));
    view.querySelector("#queue")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        for (const p of rec) await api.addBonus({ season: st.season, clan_tag: tag, player_tag: p.tag, player_name: p.name, medals: per || 0, status: "planejado", note: `Calculadora: ${p.score} pts` });
        toast(`${rec.length} jogador(es) na fila do Bônus`);
      } catch (err) { toast("Não deu: " + err.message); e.target.disabled = false; }
    });
  };
  draw();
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

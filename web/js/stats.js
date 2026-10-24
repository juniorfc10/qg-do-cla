// Cálculos em JavaScript. No modo real, o ranking vem da função SQL war_player_stats;
// aqui fica a versão equivalente usada no modo demonstração e nos resumos.

const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const r = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

export function playerStats(wars, members, attacks, players) {
  const wmap = new Map(wars.map((w) => [w.id, w]));
  const pmap = new Map(players.map((p) => [p.tag, p]));
  const out = new Map();
  const get = (tag, name, thl) => {
    if (!out.has(tag)) out.set(tag, { player_tag: tag, name, th_level: thl, wars: 0, attacks_available: 0, missed: 0, list: [], defs: [] });
    return out.get(tag);
  };
  for (const m of members) {
    const w = wmap.get(m.war_id);
    if (!w || m.side !== "clan") continue;
    const s = get(m.player_tag, m.name, m.th_level);
    s.wars++;
    s.attacks_available += w.attacks_per_member;
    if (w.state === "warEnded") {
      s.missed += Math.max(w.attacks_per_member - m.attacks_used, 0);
    }
  }
  for (const a of attacks) {
    if (!wmap.has(a.war_id)) continue;
    if (a.side === "clan") out.get(a.attacker_tag)?.list.push(a);
    else out.get(a.defender_tag)?.defs.push(a);
  }
  return [...out.values()].map((s) => {
    const p = pmap.get(s.player_tag);
    const L = s.list, used = L.length;
    const triples = L.filter((a) => a.stars === 3).length;
    const same = L.filter((a) => a.defender_th === a.attacker_th);
    return {
      player_tag: s.player_tag,
      name: p?.name ?? s.name,
      th_level: p?.th_level ?? s.th_level,
      in_clan: p?.in_clan ?? false,
      clan_name: p?.clan_name ?? null,
      wars: s.wars,
      attacks_available: s.attacks_available,
      attacks_used: used,
      missed: s.missed,
      stars: L.reduce((a, b) => a + b.stars, 0),
      avg_stars: r(avg(L.map((a) => a.stars)), 2),
      avg_destruction: r(avg(L.map((a) => +a.destruction)), 1),
      avg_duration: r(avg(L.map((a) => a.duration).filter(Boolean)), 0),
      triples,
      triple_rate: used ? r((triples / used) * 100, 1) : null,
      zero_stars: L.filter((a) => a.stars === 0).length,
      attacks_up: L.filter((a) => a.defender_th > a.attacker_th).length,
      attacks_same: same.length,
      attacks_down: L.filter((a) => a.defender_th < a.attacker_th).length,
      avg_stars_same_th: r(avg(same.map((a) => a.stars)), 2),
      defenses: s.defs.length,
      avg_stars_conceded: r(avg(s.defs.map((a) => a.stars)), 2),
    };
  }).sort((a, b) => (b.avg_stars ?? -1) - (a.avg_stars ?? -1) || (b.avg_destruction ?? 0) - (a.avg_destruction ?? 0));
}

/** Resumo de um conjunto de guerras + ranking */
export function warSummary(wars, ranking) {
  const ended = wars.filter((w) => w.state === "warEnded");
  const used = ranking.reduce((a, s) => a + s.attacks_used, 0);
  const stars = ranking.reduce((a, s) => a + s.stars, 0);
  const triples = ranking.reduce((a, s) => a + s.triples, 0);
  const missed = ranking.reduce((a, s) => a + s.missed, 0);
  const avail = ranking.reduce((a, s) => a + s.attacks_available, 0);
  const durs = ranking.filter((s) => s.avg_duration).map((s) => [s.avg_duration, s.attacks_used]);
  const durW = durs.reduce((a, [, n]) => a + n, 0);
  return {
    wars: wars.length,
    wins: ended.filter((w) => w.result === "win").length,
    losses: ended.filter((w) => w.result === "lose").length,
    ties: ended.filter((w) => w.result === "tie").length,
    attacks: used,
    avg_stars: used ? stars / used : null,
    triple_rate: used ? (triples / used) * 100 : null,
    missed,
    missed_rate: avail ? (missed / avail) * 100 : null,
    avg_duration: durW ? durs.reduce((a, [d, n]) => a + d * n, 0) / durW : null,
  };
}

/** Distribuição de jogadores por CV */
export function thDistribution(players) {
  const by = new Map();
  for (const p of players) {
    if (!by.has(p.th_level)) by.set(p.th_level, []);
    by.get(p.th_level).push(p);
  }
  return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([lvl, ps]) => ({
    th: lvl,
    count: ps.length,
    avg_exp: avg(ps.map((p) => p.exp_level)),
    avg_trophies: avg(ps.map((p) => p.trophies)),
    heroes_pct: avg(ps.map(heroPct).filter((v) => v != null)),
  }));
}

/** % dos níveis máximos dos heróis (soma níveis / soma máximos) */
export function heroPct(p) {
  const hs = p.heroes || [];
  const max = hs.reduce((a, h) => a + (h.max || 0), 0);
  return max ? (hs.reduce((a, h) => a + (h.level || 0), 0) / max) * 100 : null;
}
export function troopPct(p) {
  const ts = p.troops || [];
  const max = ts.reduce((a, h) => a + (h.max || 0), 0);
  return max ? (ts.reduce((a, h) => a + (h.level || 0), 0) / max) * 100 : null;
}

export function periodRange(key) {
  const now = new Date();
  const days = { "7": 7, "30": 30, "90": 90, "365": 365 }[key];
  if (days) return { from: new Date(now - days * 864e5), to: new Date(now.getTime() + 864e5) };
  return { from: new Date("2000-01-01"), to: new Date(now.getTime() + 864e5) };
}
export const PERIOD_LABEL = { "7": "Últimos 7 dias", "30": "Últimos 30 dias", "90": "Últimos 90 dias", "365": "Último ano", all: "Todo o histórico" };

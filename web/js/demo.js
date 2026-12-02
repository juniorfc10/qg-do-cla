// Modo demonstração: dados fictícios gerados no navegador, para ver o app antes de ligar o banco.
import { playerStats } from "./stats.js";

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ["Lobo Guará", "Mestre Kiko", "DonaBete", "Zé do Caixão", "Thor_BR", "Juju Sniper", "Capitão Nuno",
  "Ratão", "Gabi Rush", "PedroTH", "Vovó Bárbara", "Neguinho", "Tchê Gaúcho", "Sombra", "Dark Elias", "Lulinha",
  "Barão", "Magrão", "Dani Fênix", "Tio Patinhas", "Cebolinha", "Xerife", "Valquíria", "Pirata", "Furacão",
  "Mineirinho", "Baiano", "Rainha Má", "Cabeção", "Bigode", "Fofão", "Ninja"];
const OPP = ["Clã Tupã", "Guerreiros do Norte", "Os Brabos", "Legião Lusa", "Dragões BR", "Família Clash", "Elite PT",
  "Spartanos", "Raízes", "Bando da Lua", "Tropa de Elite", "Os Imortais", "Reino Sul", "Vikings BR", "Fúria Azul",
  "Clã do Sertão", "Os Lendários", "Alcateia", "Cangaço", "Estrela D'Alva"];
const HEROES = [["Barbarian King", 7], ["Archer Queen", 8], ["Minion Prince", 9], ["Grand Warden", 11], ["Royal Champion", 13]];
const HMAX = { 7: 10, 8: 20, 9: 30, 10: 40, 11: 50, 12: 65, 13: 75, 14: 85, 15: 90, 16: 95, 17: 100 };
const TROOPS = ["Barbarian", "Archer", "Giant", "Goblin", "Wall Breaker", "Balloon", "Wizard", "Healer", "Dragon", "P.E.K.K.A",
  "Baby Dragon", "Miner", "Electro Dragon", "Yeti", "Dragon Rider", "Electro Titan", "Root Rider", "Hog Rider", "Valkyrie", "Golem",
  "Witch", "Lava Hound", "Bowler", "Ice Golem", "Headhunter"];
const SPELLS = ["Lightning Spell", "Healing Spell", "Rage Spell", "Jump Spell", "Freeze Spell", "Clone Spell", "Invisibility Spell",
  "Recall Spell", "Poison Spell", "Earthquake Spell", "Haste Spell", "Skeleton Spell", "Bat Spell"];

const SIEGE = ["Wall Wrecker", "Battle Blimp", "Stone Slammer", "Siege Barracks", "Log Launcher", "Flame Flinger", "Battle Drill"];
const PETS = ["L.A.S.S.I", "Electro Owl", "Mighty Yak", "Unicorn", "Frosty", "Diggy", "Poison Lizard", "Phoenix", "Spirit Fox", "Angry Jelly"];
const EQUIP = ["Barbarian Puppet", "Rage Vial", "Earthquake Boots", "Giant Gauntlet", "Archer Puppet", "Invisibility Vial", "Giant Arrow",
  "Frozen Arrow", "Eternal Tome", "Life Gem", "Rage Gem", "Healing Tome", "Royal Gem", "Seeking Shield", "Haste Vial", "Spiky Ball"];
const BH_HEROES = [["Battle Machine", 5], ["Battle Copter", 10]];
const BH_TROOPS = ["Raged Barbarian", "Sneaky Archer", "Boxer Giant", "Beta Minion", "Bomber", "Baby Dragon", "Cannon Cart",
  "Night Witch", "Drop Ship", "Power P.E.K.K.A", "Hog Glider", "Electrofire Wizard"];
const CLANS = [
  { tag: "#2QG0CLA9", name: "QG Brasil", clan_level: 21, war_league: "Cristal I", war_wins: 412, war_losses: 133, war_ties: 9, war_win_streak: 4, position: 0 },
  { tag: "#9QG2ACAD", name: "QG Academia", clan_level: 12, war_league: "Ouro II", war_wins: 96, war_losses: 61, war_ties: 3, war_win_streak: 1, position: 1 },
];

const tag = (r) => "#" + Array.from({ length: 8 }, () => "0289PYLQGRJCUV"[Math.floor(r() * 14)]).join("");

function build() {
  const r = rng(20261024);
  const now = Date.now();
  const day = 864e5;

  const thPool = [17, 17, 16, 16, 16, 16, 15, 15, 15, 15, 15, 14, 14, 14, 14, 14, 13, 13, 13, 13, 12, 12, 12, 12, 11, 11, 11, 10, 10, 9, 15, 13];
  const roles = ["leader", "coLeader", "coLeader", "coLeader", "admin", "admin", "admin", "admin"];

  const players = NAMES.map((name, i) => {
    const thl = thPool[i];
    const fill = 0.55 + r() * 0.45;
    const heroes = HEROES.filter(([, need]) => thl >= need).map(([hn, need]) => {
      const max = Math.max(5, Math.round(HMAX[thl] * (hn === "Royal Champion" ? 0.5 : hn === "Grand Warden" ? 0.8 : hn === "Minion Prince" ? 0.9 : 1)));
      return { name: hn, level: Math.max(1, Math.round(max * Math.min(1, fill + (r() - 0.5) * 0.15))), max };
    });
    const troops = TROOPS.slice(0, Math.min(TROOPS.length, 8 + thl)).map((t) => {
      const max = Math.max(2, Math.round(thl * 0.7 + r() * 3));
      return { name: t, level: Math.max(1, Math.round(max * Math.min(1, fill + 0.1 + (r() - 0.5) * 0.2))), max };
    });
    const spells = SPELLS.slice(0, Math.min(SPELLS.length, thl - 3)).map((s) => {
      const max = Math.max(2, Math.round(thl * 0.45));
      return { name: s, level: Math.max(1, Math.round(max * Math.min(1, fill + 0.1))), max };
    });
    if (thl >= 12) SIEGE.slice(0, Math.min(SIEGE.length, thl - 10)).forEach((t) => troops.push({ name: t, level: Math.max(1, Math.round(4 * fill)), max: 4 }));
    if (thl >= 14) PETS.slice(0, Math.min(PETS.length, (thl - 13) * 3)).forEach((t) => troops.push({ name: t, level: Math.max(1, Math.round(10 * fill)), max: 10 }));
    const equipment = thl >= 8 ? EQUIP.slice(0, Math.min(EQUIP.length, thl - 4)).map((e, k) => {
      const max = k % 3 === 0 ? 27 : 18;
      return { name: e, level: Math.max(1, Math.round(max * Math.min(1, fill - 0.1 + r() * 0.2))), max };
    }) : [];
    const bhl = Math.min(10, Math.max(4, thl - 6));
    const builder_heroes = BH_HEROES.filter(([, need]) => bhl >= need).map(([hn]) => {
      const max = hn === "Battle Machine" ? 35 : 35;
      return { name: hn, level: Math.max(1, Math.round(max * Math.min(1, fill * (bhl / 10)))), max };
    });
    const builder_troops = BH_TROOPS.slice(0, bhl + 2).map((t) => ({ name: t, level: Math.max(1, Math.round(18 * Math.min(1, fill * (bhl / 10)))), max: 18 }));
    const C = i < 22 ? CLANS[0] : CLANS[1];
    const trophies = Math.round(1800 + thl * 260 + (r() - 0.5) * 900);
    return {
      tag: tag(r), name, role: roles[i] || "member", th_level: thl, th_weapon: thl >= 12 ? 1 + Math.floor(r() * 5) : null,
      exp_level: Math.round(80 + thl * 13 + r() * 40), trophies, best_trophies: trophies + Math.round(r() * 800),
      war_stars: Math.round(200 + thl * 60 + r() * 900), attack_wins: Math.round(r() * 120), defense_wins: Math.round(r() * 20),
      donations: Math.round(r() * 2500), donations_received: Math.round(r() * 1800),
      league_name: thl >= 15 ? "Legend League" : thl >= 13 ? "Titan League I" : "Champion League II", league_icon: null,
      builder_hall: bhl, builder_trophies: Math.round(1500 + bhl * 350 + r() * 600), builder_heroes, builder_troops,
      capital_contributions: Math.round(r() * 400000), clan_tag: C.tag, clan_name: C.name,
      war_preference: r() > 0.12 ? "in" : "out", heroes, troops, spells, equipment, in_clan: true,
      skill: 0.35 + r() * 0.6, updated_at: new Date(now - 2 * 36e5).toISOString(),
    };
  });
  // dois ex-membros com histórico
  players.push({ ...players[9], tag: tag(r), name: "Saiu Ontem", in_clan: false, skill: 0.3 });
  players.push({ ...players[20], tag: tag(r), name: "Ex-Membro", in_clan: false, skill: 0.5 });

  const snapshots = new Map();
  for (const p of players) {
    const pts = [];
    let tro = p.trophies - Math.round(r() * 500), hsum = p.heroes.reduce((a, h) => a + h.level, 0) - Math.round(4 + r() * 10);
    let ws = p.war_stars - 140;
    for (let d = 60; d >= 0; d -= 1) {
      tro += Math.round((r() - 0.42) * 40); ws += r() < 0.35 ? Math.round(r() * 6) : 0;
      if (r() < 0.12) hsum += 1;
      pts.push({ player_tag: p.tag, snap_date: new Date(now - d * day).toISOString().slice(0, 10), trophies: d === 0 ? p.trophies : tro,
        war_stars: d === 0 ? p.war_stars : ws, heroes_total: d === 0 ? p.heroes.reduce((a, h) => a + h.level, 0) : Math.min(hsum, p.heroes.reduce((a, h) => a + h.level, 0)),
        th_level: p.th_level, exp_level: p.exp_level });
    }
    snapshots.set(p.tag, pts);
  }

  const wars = [], members = [], attacks = [];
  function makeWar(C, id, type, start, size, apm, state, extra = {}) {
    const clanTag = C.tag;
    const roster = players.filter((p, i) => p.clan_tag === clanTag && (state === "warEnded" && !p.in_clan ? i % 2 === 0 : p.in_clan) && p.war_preference === "in")
      .sort(() => r() - 0.5).slice(0, size).sort((a, b) => b.th_level - a.th_level || b.exp_level - a.exp_level);
    size = roster.length;
    const oppTh = roster.map((p) => Math.max(9, Math.min(17, p.th_level + Math.round((r() - 0.45) * 2))));
    const opp = oppTh.map((thl, i) => ({ tag: tag(r), th: thl, pos: i + 1 }));
    roster.forEach((p, i) => members.push({ war_id: id, player_tag: p.tag, side: "clan", name: p.name, th_level: p.th_level, map_position: i + 1, attacks_used: 0 }));
    opp.forEach((o) => members.push({ war_id: id, player_tag: o.tag, side: "opponent", name: "Inimigo " + o.pos, th_level: o.th, map_position: o.pos, attacks_used: 0,
      forca: Math.round((55 + ((o.pos * 37 + id.length * 11) % 45)) * 10) / 10, cv_efetivo: o.th - ((o.pos * 7) % 3) * 0.5 }));
    let order = 1;
    const best = new Map();
    const progress = state === "inWar" ? 0.55 : 1;
    const ours = { stars: 0, destr: 0, attacks: 0 }, theirs = { stars: 0, destr: 0, attacks: 0 };
    roster.forEach((p, i) => {
      for (let k = 0; k < apm; k++) {
        if (r() > progress || r() < 0.06) continue; // ataque não usado
        const ti = Math.max(0, Math.min(opp.length - 1, i + Math.round((r() - 0.5) * 4) - (k ? 2 : 0)));
        const o = opp[ti];
        const diff = o.th - p.th_level;
        const pw = p.skill - diff * 0.25 + (r() - 0.5) * 0.5;
        const stars = pw > 0.75 ? 3 : pw > 0.35 ? 2 : pw > 0.05 ? 1 : 0;
        const destr = stars === 3 ? 100 : Math.min(99, Math.round(35 + stars * 22 + r() * 15));
        attacks.push({ war_id: id, attack_order: order++, side: "clan", attacker_tag: p.tag, defender_tag: o.tag, attacker_th: p.th_level,
          defender_th: o.th, attacker_pos: i + 1, defender_pos: o.pos, stars, destruction: destr, duration: Math.round(70 + r() * 105) });
        members.find((m) => m.war_id === id && m.player_tag === p.tag).attacks_used++;
        ours.attacks++;
        const prev = best.get(o.tag) || { s: 0, d: 0 };
        if (stars > prev.s || (stars === prev.s && destr > prev.d)) best.set(o.tag, { s: stars, d: destr });
      }
    });
    best.forEach((b) => { ours.stars += b.s; ours.destr += b.d; });
    const tb = new Map();
    opp.forEach((o, i) => {
      for (let k = 0; k < apm; k++) {
        if (r() > progress * 0.92) continue;
        const ti = Math.max(0, Math.min(roster.length - 1, i + Math.round((r() - 0.5) * 4)));
        const d = roster[ti];
        const pw = 0.62 - (d.th_level - o.th) * 0.25 + (r() - 0.5) * 0.55;
        const stars = pw > 0.75 ? 3 : pw > 0.35 ? 2 : pw > 0.05 ? 1 : 0;
        const destr = stars === 3 ? 100 : Math.min(99, Math.round(35 + stars * 22 + r() * 15));
        attacks.push({ war_id: id, attack_order: order++, side: "opponent", attacker_tag: o.tag, defender_tag: d.tag, attacker_th: o.th,
          defender_th: d.th_level, attacker_pos: o.pos, defender_pos: ti + 1, stars, destruction: destr, duration: Math.round(70 + r() * 105) });
        members.find((m) => m.war_id === id && m.player_tag === o.tag).attacks_used++;
        theirs.attacks++;
        const prev = tb.get(d.tag) || { s: 0, d: 0 };
        if (stars > prev.s || (stars === prev.s && destr > prev.d)) tb.set(d.tag, { s: stars, d: destr });
      }
    });
    tb.forEach((b) => { theirs.stars += b.s; theirs.destr += b.d; });
    const cd = +(ours.destr / size).toFixed(2), od = +(theirs.destr / size).toFixed(2);
    const result = state !== "warEnded" ? null : ours.stars !== theirs.stars ? (ours.stars > theirs.stars ? "win" : "lose") : cd !== od ? (cd > od ? "win" : "lose") : "tie";
    const startD = new Date(start);
    wars.push({
      id, war_type: type, type_confirmed: true, state, team_size: size, attacks_per_member: apm,
      preparation_start: new Date(start - 23 * 36e5).toISOString(), start_time: startD.toISOString(),
      end_time: new Date(start + 24 * 36e5).toISOString(), clan_tag: clanTag, clan_name: C.name,
      clan_stars: ours.stars, clan_destruction: cd, clan_attacks: ours.attacks,
      opponent_tag: tag(r), opponent_name: OPP[wars.length % OPP.length], opponent_badge: null,
      opponent_stars: theirs.stars, opponent_destruction: od, opponent_attacks: theirs.attacks, result, ...extra,
    });
  }

  // guerras normais a cada ~2,5 dias (fora da CWL), amistosas de vez em quando, CWL no início do mês
  const cwlStart = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 2, 12).getTime();
  const prevCwl = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 1, 2, 12).getTime();
  let n = 0;
  for (let t = now - 70 * day; t < now - 1.2 * day; t += (2.2 + r()) * day) {
    const inCwl = (t >= cwlStart - day && t < cwlStart + 9 * day) || (t >= prevCwl - day && t < prevCwl + 9 * day);
    if (inCwl) continue;
    makeWar(CLANS[0], `demo-n${n++}`, r() < 0.22 ? "friendly" : "normal", t, r() < 0.3 ? 20 : 15, 2, "warEnded");
  }
  for (const [base, season] of [[prevCwl, "prev"], [cwlStart, "cur"]]) {
    for (let i = 0; i < 7; i++) {
      const t = base + i * day;
      if (t > now - 3 * 36e5) break;
      const s = new Date(base).toISOString().slice(0, 7);
      makeWar(CLANS[0], `demo-cwl-${season}-${i}`, "cwl", t, 15, 1, "warEnded", { cwl_season: s, cwl_round: i + 1 });
      makeWar(CLANS[1], `demo-cwl2-${season}-${i}`, "cwl", t, 8, 1, "warEnded", { cwl_season: s, cwl_round: i + 1 });
    }
  }
  for (let t = now - 60 * day, k = 0; t < now - 1.5 * day; t += (3.5 + r() * 2) * day, k++) {
    makeWar(CLANS[1], `demo-s${k}`, r() < 0.35 ? "friendly" : "normal", t, 8, 2, "warEnded");
  }
  makeWar(CLANS[0], "demo-live", "normal", now - 9 * 36e5, 15, 2, "inWar");
  wars.sort((a, b) => new Date(b.start_time) - new Date(a.start_time));

  const clans = CLANS.map((C) => ({ ...C, description: "Clã de demonstração", badge_url: null, is_war_log_public: true,
    members: players.filter((p) => p.in_clan && p.clan_tag === C.tag).length, updated_at: new Date(now - 36e5 * 0.6).toISOString() }));
  return { clans, players, snapshots, wars, members, attacks };
}

export function demoBackend() {
  const D = build();
  let villageCache = null;
  const delay = (v) => new Promise((res) => setTimeout(() => res(structuredClone(v)), 120));
  const RKEY = "qg.demo.reports";
  let reports = [];
  try { reports = JSON.parse(localStorage.getItem(RKEY)) || []; } catch { /* */ }
  const saveReports = () => { try { localStorage.setItem(RKEY, JSON.stringify(reports)); } catch { /* */ } };
  // evoluções e passagens pelo clã de exemplo
  const rr = rng(77);
  const upgrades = new Map(), clanLog = new Map();
  const SIEGE_S = new Set(SIEGE), PETS_S = new Set(PETS);
  for (const p of D.players) {
    const ups = [];
    const pool = [...p.heroes.map((u) => ["hero", u]), ...p.troops.map((u) => [SIEGE_S.has(u.name) ? "siege" : PETS_S.has(u.name) ? "pet" : "troop", u]),
      ...p.spells.map((u) => ["spell", u]), ...p.equipment.map((u) => ["equipment", u])];
    const n = 8 + Math.floor(rr() * 30);
    for (let i = 0; i < n; i++) {
      const [cat, u] = pool[Math.floor(rr() * pool.length)];
      const days = Math.floor(rr() * 150);
      const to = Math.max(2, u.level - Math.floor(days / 40));
      ups.push({ id: i, player_tag: p.tag, category: cat, name: u.name, from_level: to - 1, to_level: to,
        detected_at: new Date(Date.now() - days * 864e5).toISOString() });
    }
    if (rr() < 0.3) ups.push({ id: 999, player_tag: p.tag, category: "cv", name: "Town Hall", from_level: p.th_level - 1, to_level: p.th_level,
      detected_at: new Date(Date.now() - Math.floor(rr() * 120) * 864e5).toISOString() });
    upgrades.set(p.tag, ups.sort((a, b) => b.detected_at.localeCompare(a.detected_at)));
    const C = D.clans.find((c) => c.tag === p.clan_tag) || D.clans[0];
    const joined = Date.now() - (30 + Math.floor(rr() * 700)) * 864e5;
    const stays = [];
    if (p.role !== "member" && rr() < 0.8) {
      const promo = joined + (Date.now() - joined) * (0.3 + rr() * 0.4);
      stays.push({ player_tag: p.tag, clan_tag: C.tag, clan_name: C.name, role: "member", first_seen: new Date(joined).toISOString(), last_seen: new Date(promo).toISOString() });
      stays.push({ player_tag: p.tag, clan_tag: C.tag, clan_name: C.name, role: p.role, first_seen: new Date(promo).toISOString(), last_seen: p.in_clan ? new Date().toISOString() : new Date(Date.now() - 3 * 864e5).toISOString() });
    } else {
      stays.push({ player_tag: p.tag, clan_tag: C.tag, clan_name: C.name, role: p.role, first_seen: new Date(joined).toISOString(), last_seen: p.in_clan ? new Date().toISOString() : new Date(Date.now() - 3 * 864e5).toISOString() });
    }
    if (rr() < 0.25) { const o = D.clans.find((c) => c.tag !== C.tag); if (o) stays.unshift({ player_tag: p.tag, clan_tag: o.tag, clan_name: o.name, role: "member",
      first_seen: new Date(joined - 120 * 864e5).toISOString(), last_seen: new Date(joined - 2 * 864e5).toISOString() }); }
    clanLog.set(p.tag, stays.sort((a, b) => b.first_seen.localeCompare(a.first_seen)));
  }

  // eventos de exemplo: raides, capital, jogos e avisos
  const EV = (() => {
    const r = rng(4242), out = { raids: [], raidMembers: [], capital: [], games: [], avisos: [] };
    const fri = (k) => { const d = new Date(); d.setUTCHours(7, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7) - 7 * k); return d; };
    const ENEMIES = ["cool players", "Winterkiosk", "Os Brabos", "Família Clash", "Vikings BR", "Reino Sul", "Legião Lusa", "Alcateia"];
    for (const C of D.clans) {
      const mem = D.players.filter((p) => p.clan_tag === C.tag && p.in_clan);
      for (let k = 0; k < 8; k++) {
        const start = fri(k), end = new Date(start.getTime() + 3 * 864e5), live = k === 0 && Date.now() < end.getTime();
        let total = 0, attacks = 0;
        mem.forEach((p, i) => {
          if (r() < (live ? 0.35 : 0.15)) return;                     // não atacou
          const a = live ? 1 + Math.floor(r() * 6) : 5 + (r() < 0.4 ? 1 : 0);
          const loot = Math.round(a * (1800 + r() * 1600));
          total += loot; attacks += a;
          out.raidMembers.push({ clan_tag: C.tag, start_time: start.toISOString(), player_tag: p.tag, name: p.name, attacks: a, attack_limit: 5, bonus_limit: a > 5 ? 1 : 0, looted: loot });
        });
        const raidsDone = live ? 3 : 5 + Math.floor(r() * 2);
        const log = Array.from({ length: raidsDone }, (_, j) => ({ tag: "#E" + j, name: ENEMIES[(j + k) % ENEMIES.length], level: 8 + Math.floor(r() * 3),
          attacks: 22 + Math.floor(r() * 10), districts: 8, destroyed: live && j === raidsDone - 1 ? 5 : 8,
          detail: ["Capital Peak", "Barbarian Camp", "Wizard Valley", "Balloon Lagoon", "Builder's Workshop", "Dragon Cliffs", "Golem Quarry", "Skeleton Park"]
            .map((n, x) => ({ name: n, hall: n === "Capital Peak" ? 9 : 5, pct: live && j === raidsDone - 1 && x > 4 ? Math.round(r() * 90) : 100, stars: 3, attacks: 2 + Math.floor(r() * 3), loot: 2000 + Math.round(r() * 4000) })) }));
        out.raids.push({ clan_tag: C.tag, start_time: start.toISOString(), end_time: end.toISOString(), state: live ? "ongoing" : "ended",
          capital_total_loot: total, raids_completed: raidsDone, total_attacks: attacks, districts_destroyed: log.reduce((a, l) => a + l.destroyed, 0),
          offensive_reward: live ? 0 : 1100 + Math.round(r() * 300), defensive_reward: live ? 0 : 250 + Math.round(r() * 150), attack_log: log, defense_log: [] });
      }
      // capital: 90 dias de fotos
      let pts = C.position ? 2100 : 4700, lv = [10, 5, 5, 5, 5, 5, 4, 4, 3];
      const names = ["Capital Peak", "Barbarian Camp", "Wizard Valley", "Balloon Lagoon", "Builder's Workshop", "Dragon Cliffs", "Golem Quarry", "Skeleton Park", "Goblin Mines"];
      if (C.position) lv = [7, 4, 4, 3, 3, 2, 2, 1, 0];
      for (let d = 90; d >= 0; d--) {
        pts += Math.round((r() - 0.35) * 18);
        if (d === 40 && C.position === 0) lv[7] = 5;
        if (d === 12) lv[8] = Math.min(5, lv[8] + 1);
        out.capital.push({ clan_tag: C.tag, snap_date: new Date(Date.now() - d * 864e5).toISOString().slice(0, 10), capital_hall: lv[0], points: pts,
          league: C.position ? "Ouro II" : "Cristal I", districts: names.map((n, i) => ({ id: 70000000 + i, name: n, level: lv[i] })).filter((x) => x.level > 0) });
      }
      // jogos: este mês e o anterior
      const now = new Date();
      for (const back of [0, 1]) {
        const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
        const season = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        mem.forEach((p) => {
          const base = 50000 + Math.round(r() * 200000);
          const got = r() < 0.2 ? 0 : Math.min(10000, Math.round(r() * (back ? 11000 : 7000) / 50) * 50);
          out.games.push({ season, player_tag: p.tag, clan_tag: C.tag, name: p.name, start_value: base, current_value: base + got, late_start: false });
        });
      }
    }
    const inH = (h) => new Date(Date.now() + h * 36e5).toISOString();
    out.avisos.push(
      { id: "a1", tipo: "evento", titulo: "Portais do Pânico", descricao: "Colete elixir ácido nas batalhas e troque por medalhas da fenda.", link: null, starts_at: null, ends_at: inH(9.9), created_by_email: "voce@exemplo.com", created_at: inH(-20) },
      { id: "a2", tipo: "gratis", titulo: "Baú grátis na Supercell Store", descricao: "Resgate o presente diário de graça na loja.", link: "https://store.supercell.com/pt/clashofclans", starts_at: null, ends_at: inH(30), created_by_email: "voce@exemplo.com", created_at: inH(-3) },
      { id: "a3", tipo: "loja", titulo: "Bilhete de evento", descricao: "R$ 15,50 na Supercell Store.", link: "https://store.supercell.com/pt/clashofclans", starts_at: null, ends_at: inH(57), created_by_email: "voce@exemplo.com", created_at: inH(-1) });
    return out;
  })();

  // bônus de exemplo: temporadas anteriores
  const seasonOf = (m) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - m); return d.toISOString().slice(0, 7); };
  const bonus = [];
  const main = D.players.filter((p) => p.clan_tag === D.clans[0].tag && p.in_clan);
  [[1, [0, 3, 5, 8, 11]], [2, [1, 2, 6, 9, 13]], [3, [0, 4, 7, 10, 14]]].forEach(([m, idx]) => idx.forEach((i, k) => {
    const p = main[i]; if (!p) return;
    bonus.push({ id: crypto.randomUUID(), season: seasonOf(m), clan_tag: p.clan_tag, player_tag: p.tag, player_name: p.name,
      medals: 50 + (k % 2) * 10, status: "enviado", note: null, created_by_email: "colider@exemplo.com",
      created_at: new Date(Date.now() - m * 30 * 864e5 + k * 6e5).toISOString() });
  }));
  [2, 12].forEach((i) => { const p = main[i]; if (p) bonus.push({ id: crypto.randomUUID(), season: seasonOf(0), clan_tag: p.clan_tag,
    player_tag: p.tag, player_name: p.name, medals: 60, status: "planejado", note: "Combinado na reunião", created_by_email: "voce@exemplo.com",
    created_at: new Date().toISOString() }); });
  const access = [{ email: "voce@exemplo.com", nome: "Você", is_admin: true, created_at: new Date().toISOString() },
    { email: "lucas@qg-do-cla.app", username: "lucas", nome: "Lucas (colíder)", is_admin: true, player_tag: main[3]?.tag, created_at: new Date().toISOString() },
    { email: "bia@qg-do-cla.app", username: "bia", nome: "Bia", is_admin: false, player_tag: main[5]?.tag, created_at: new Date().toISOString() }];

  const inRange = (w, from, to, types, clan) =>
    (!clan || w.clan_tag === clan) && (!types?.length || types.includes(w.war_type)) &&
    (!from || new Date(w.start_time) >= new Date(from)) && (!to || new Date(w.start_time) < new Date(to));

  // estado das ferramentas no modo demonstração
  const X = {
    plans: new Map(), warPlans: new Map(), policies: new Map(),
    layouts: [[17, "guerra", "Anti 3 estrelas — CWL", "Mestre Kiko", 14, 6], [17, "liga", "Base de liga com CC central", "Lobo Guará", 9, 4], [16, "guerra", "Anel de infernos", "DonaBete", 21, 8],
      [16, "farm", "Farm protege elixir negro", "Barão", 5, 2], [15, "guerra", "Ilha com Águia no meio", "Lulinha", 7, 3], [17, "trofeus", "Push lendária", "PedroTH", 3, 1]]
      .map(([th, tipo, titulo, autor, usos, votos], i) => ({ id: "lay" + i, th, tipo, titulo, link: "https://link.clashofclans.com/pt?action=OpenLayout&id=TH" + th + "%3AWB%3AAAAAEwAAAAI", imagem: null,
        notas: i === 0 ? "Testada na última Liga: segurou 2★ em 5 de 7 ataques." : null, autor_email: "m" + i + "@demo", autor_nome: autor, usos, created_at: new Date(Date.now() - i * 864e5).toISOString(),
        layout_votos: Array.from({ length: votos }, (_, k) => ({ email: "v" + k + "@demo" })) })), guides: [], feedback: [],
    chat: [["Lobo Guará", "Bora atacar cedo hoje, galera!"], ["Mestre Kiko", "Já usei os 2 ataques ✅"], ["DonaBete", "Alguém tem dica pra base do #3?"]]
      .map(([nome, body], i) => ({ id: i + 1, email: `m${i}@demo`, nome, body, created_at: new Date(Date.now() - (3 - i) * 36e5).toISOString() })),
    cwl() {
      // grupo de 8 clãs com 7 rodadas: as primeiras encerradas, uma em batalha e o resto na preparação
      const rr = rng(909), size = 15;
      const ours = D.players.filter((p) => p.clan_tag === D.clans[0].tag && p.in_clan).slice(0, size);
      const names = ["Clã Tupã", "Guerreiros do Norte", "Os Brabos", "Legião Lusa", "Dragões BR", "Spartanos", "Vikings BR"];
      const clans = [{ tag: D.clans[0].tag, name: D.clans[0].name, members: ours.map((p, i) => ({ tag: p.tag, name: p.name, th: p.th_level, f: 70 + (i * 13) % 30, cv: p.th_level - ((i * 7) % 3) * 0.5, d: { herois: 65 + (i * 11) % 35, lab: 70 + (i * 7) % 30 } })) },
        ...names.map((n, k) => ({ tag: "#CWL" + k, name: n, members: Array.from({ length: size }, (_, i) => ({ tag: `#O${k}x${i}`, name: `${n.split(" ")[0]} ${i + 1}`, th: Math.max(11, 17 - Math.floor(i / 3) - (k % 3 === 0 ? 1 : 0)), f: 60 + ((i * 17 + k * 5) % 40), cv: Math.max(11, 17 - Math.floor(i / 3)) - ((i + k) % 4) * 0.5 })) }))];
      const skill = clans.map((c, k) => (k === 0 ? 0.62 : 0.4 + rr() * 0.4));
      const ids = clans.map((_, i) => i), wars = {};
      const doneRounds = Math.min(7, Math.max(1, new Date().getDate() - 1));
      for (let r = 0; r < 7; r++) {
        const rot = [ids[0], ...ids.slice(1).map((_, i) => ids[1 + ((i + r) % 7)])];
        for (let k = 0; k < 4; k++) {
          const a = rot[k], b = rot[7 - k];
          const state = r < doneRounds - 1 ? "warEnded" : r === doneRounds - 1 ? "inWar" : "preparation";
          const side = (ci, oi) => {
            const c = clans[ci], o = clans[oi];
            const m = c.members.map((x, i) => {
              const live = state === "warEnded" || (state === "inWar" && rr() < 0.6);
              const miss = state === "warEnded" && rr() < 0.04;
              const pw = skill[ci] - (o.members[i].th - x.th) * 0.25 + (rr() - 0.5) * 0.6;
              const st = pw > 0.7 ? 3 : pw > 0.3 ? 2 : pw > 0 ? 1 : 0;
              return { tag: x.tag, name: x.name, th: x.th, pos: i + 1, atk: state !== "preparation" && live && !miss ? [{ d: o.members[i].tag, s: st, p: st === 3 ? 100 : 40 + st * 20 + Math.round(rr() * 15), t: 150 }] : [] };
            });
            const stars = m.reduce((s, x) => s + (x.atk[0]?.s || 0), 0);
            return { tag: c.tag, name: c.name, badge: null, stars, destr: +(m.reduce((s, x) => s + (x.atk[0]?.p || 0), 0) / size).toFixed(2), attacks: m.filter((x) => x.atk.length).length, m };
          };
          wars[`#W${r}${k}`] = { r: r + 1, state, size, tags: [clans[a].tag, clans[b].tag], a: side(a, b), b: side(b, a) };
        }
      }
      const season = new Date().toISOString().slice(0, 7);
      return { season, clan_tag: D.clans[0].tag, league: "Crystal League I", state: "inWar", data: { clans, wars, rounds: 7 }, updated_at: new Date().toISOString() };
    },
  };

  return {
    isDemo: true,
    session: () => ({ email: "voce@exemplo.com" }),
    handleRedirect: () => false,
    sendLogin: async () => {},
    loginPassword: async () => {},
    changeMyPassword: async () => delay(null),
    adminCreateUser: async ({ username, isAdmin, nome, playerTag }) => {
      const u = username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,24}$/.test(u)) throw new Error("Usuário inválido: use de 3 a 24 letras minúsculas, números, ponto, traço ou _");
      if (access.some((a) => a.username === u)) throw new Error("Esse usuário já existe");
      access.push({ email: `${u}@qg-do-cla.app`, username: u, nome: nome || null, player_tag: playerTag || null, is_admin: !!isAdmin, created_at: new Date().toISOString() });
      return delay(u);
    },
    adminSetPassword: async () => delay(null),
    adminDeleteUser: async (email) => { const i = access.findIndex((a) => a.email === email); if (i >= 0) access.splice(i, 1); return delay(null); },
    verifyCode: async () => {},
    logout: async () => {},
    me: () => delay({ email: "voce@exemplo.com", member: true, admin: !new URLSearchParams(location.search).has("membro"), tag: D.players[0].tag, username: "voce" }),
    signup: async () => delay({ ok: true }),
    linkTag: async ({ tag, token }) => delay({ ok: true, tag, lider: true, verificada: !!token }),
    ajustesQG: async () => delay({ exigir_token: X.aj?.exigir_token ?? true, acesso_livre: X.aj?.acesso_livre ?? true, lideres_admin: X.aj?.lideres_admin ?? true }),
    salvarAjustesQG: async (p) => { X.aj = { ...(X.aj || {}), ...p }; return delay(1); },
    village: async (tag) => {
      if (tag !== D.players[0].tag) return delay(null);
      if (!villageCache) {
        const d = await (await fetch("data/exemplo-vila.json")).json();
        d.timestamp = Math.floor(Date.now() / 1000) - 5400; // copiado há 1h30
        villageCache = { player_tag: tag, data: d, exported_at: new Date(d.timestamp * 1000).toISOString() };
      }
      return delay(villageCache);
    },
    saveVillage: async (tag, data) => { villageCache = { player_tag: tag, data, exported_at: new Date((data.timestamp || Date.now() / 1000) * 1000).toISOString() }; return delay(null); },

    clans: () => delay(D.clans),
    linkLogin: async () => delay(null),
    links: () => delay([{ code: "K7M2QX9PRT", email: "voce@demo", created_at: new Date().toISOString(), last_used_at: null, uses: 0 }]),
    adminCreateLink: async () => delay("H3NV8RTQ2K"),
    adminNewLink: async () => delay("Z9PQ4MV7TX"),
    adminRevokeLinks: async () => delay(null),
    myAccessCode: async () => delay("K7M2QX9PRT"),
    unclaimedPlayers: () => delay(D.players.filter((p) => p.in_clan).slice(0, 12).map((p) => ({ tag: p.tag, name: p.name, th_level: p.th_level, clan_name: p.clan_name, role: p.role }))),
    refreshNow: () => delay({ ok: true }),
    lastRun: () => delay({ finished_at: D.clans[0].updated_at, ok: true }),
    players: ({ all = false, clan } = {}) => delay(D.players.filter((p) => (all || p.in_clan) && (!clan || p.clan_tag === clan)).sort((a, b) => b.th_level - a.th_level || b.exp_level - a.exp_level)),
    player: (t) => delay(D.players.find((p) => p.tag === t) || null),
    snapshots: (t) => delay(D.snapshots.get(t) || []),
    wars: ({ from, to, types, clan, limit = 500 } = {}) => delay(D.wars.filter((w) => inRange(w, from, to, types, clan)).slice(0, limit)),
    warDataMany: (ids) => delay({ members: D.members.filter((m) => ids.includes(m.war_id) && m.side !== "opponent"), attacks: D.attacks.filter((a) => ids.includes(a.war_id)), opps: D.members.filter((m) => ids.includes(m.war_id) && m.forca != null) }),
    raidsRange: (clan, from, to) => delay(EV.raidMembers.filter((r) => (!clan || r.clan_tag === clan) && new Date(r.start_time) >= new Date(from) && new Date(r.start_time) < new Date(to))),
    warAttacksMany: (ids) => delay({ members: D.members.filter((m) => ids.includes(m.war_id) && m.side !== "opponent"), attacks: D.attacks.filter((a) => ids.includes(a.war_id) && a.side === "clan"), opps: D.members.filter((m) => ids.includes(m.war_id) && m.forca != null) }),
    war: (id) => delay({ war: D.wars.find((w) => w.id === id) || null, members: D.members.filter((m) => m.war_id === id), attacks: D.attacks.filter((a) => a.war_id === id) }),
    warStats: ({ from, to, types, clan }) => {
      const ws = D.wars.filter((w) => inRange(w, from, to, types, clan) && ["inWar", "warEnded"].includes(w.state));
      const ids = new Set(ws.map((w) => w.id));
      return delay(playerStats(ws, D.members.filter((m) => ids.has(m.war_id)), D.attacks.filter((a) => ids.has(a.war_id)), D.players));
    },
    playerWarHistory: (t) => {
      const wmap = new Map(D.wars.map((w) => [w.id, w]));
      const wrap = (a) => ({ ...a, wars: wmap.get(a.war_id) });
      return delay({
        attacks: D.attacks.filter((a) => a.side === "clan" && a.attacker_tag === t).map(wrap),
        defs: D.attacks.filter((a) => a.side === "opponent" && a.defender_tag === t).map(wrap),
        parts: D.members.filter((m) => m.side === "clan" && m.player_tag === t).map(wrap),
      });
    },

    playerUpgrades: (t) => delay(upgrades.get(t) || []),
    playerClanLog: (t) => delay(clanLog.get(t) || []),

    raids: (clan) => delay(EV.raids.filter((r) => r.clan_tag === clan)),
    raidMembers: (clan, start) => delay(EV.raidMembers.filter((m) => m.clan_tag === clan && m.start_time === new Date(start).toISOString())),
    capitalSnaps: (clan) => delay(EV.capital.filter((c) => c.clan_tag === clan)),
    gamesPoints: (season, clan) => delay(EV.games.filter((g) => g.season === season && (!clan || g.clan_tag === clan))),
    gamesSeasons: () => delay([...new Set(EV.games.map((g) => g.season))].sort().reverse()),
    avisos: () => delay(EV.avisos),
    addAviso: async (a) => { const r = { ...a, id: crypto.randomUUID(), created_at: new Date().toISOString(), created_by_email: "voce@exemplo.com" }; EV.avisos.unshift(r); return delay(r); },
    deleteAviso: async (id) => { const i = EV.avisos.findIndex((a) => a.id === id); if (i >= 0) EV.avisos.splice(i, 1); return delay(null); },

    reports: () => delay(reports.map(({ data, ...rest }) => rest)),
    createReport: async (rep) => {
      const row = { ...rep, id: crypto.randomUUID(), created_at: new Date().toISOString(), created_by_email: "voce@exemplo.com", revoked: false };
      reports.unshift(row); saveReports();
      return delay(row);
    },
    revokeReport: async (id) => { const x = reports.find((y) => y.id === id); if (x) x.revoked = true; saveReports(); return delay(null); },
    publicReport: (slug) => delay(reports.find((x) => x.slug === slug && !x.revoked) || null),

    bonuses: ({ clan, player } = {}) => delay(bonus.filter((b) => (!clan || b.clan_tag === clan) && (!player || b.player_tag === player))
      .sort((a, b) => b.season.localeCompare(a.season) || b.created_at.localeCompare(a.created_at))),
    addBonus: async (row) => { const r = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), created_by_email: "voce@exemplo.com" }; bonus.push(r); return delay(r); },
    updateBonus: async (id, patch) => { Object.assign(bonus.find((b) => b.id === id) || {}, patch); return delay(null); },
    deleteBonus: async (id) => { const i = bonus.findIndex((b) => b.id === id); if (i >= 0) bonus.splice(i, 1); return delay(null); },

    // ---------- ferramentas (análise, planejador, plano de guerra, liga, guias, taverna, feedback) ----------
    tagLookup: async () => delay(null),
    requestTagLookup: async () => { throw new Error("No modo demonstração não dá para buscar no jogo"); },
    plan: async (t) => delay(X.plans.get(t) || null),
    savePlan: async (t, items) => { X.plans.set(t, { player_tag: t, items }); return delay(null); },
    warPlan: async (id) => delay(X.warPlans.get(id) || null),
    saveWarPlan: async (id, plan) => { X.warPlans.set(id, { war_id: id, ...plan }); return delay(null); },
    cwlSeasons: async (clan) => delay([...new Set(D.wars.filter((w) => w.war_type === "cwl" && (!clan || w.clan_tag === clan)).map((w) => w.cwl_season))].sort().reverse()),
    cwlSeason: async (clan, season) => {
      const ws = D.wars.filter((w) => w.war_type === "cwl" && w.cwl_season === season && (!clan || w.clan_tag === clan)).sort((a, b) => a.cwl_round - b.cwl_round);
      const ids = new Set(ws.map((w) => w.id));
      return delay({ wars: ws, members: D.members.filter((m) => ids.has(m.war_id) && m.side === "clan"), opps: D.members.filter((m) => ids.has(m.war_id) && m.forca != null),
        attacks: D.attacks.filter((a) => ids.has(a.war_id) && a.side === "clan").map((a, i) => ({ ...a, seen_at: new Date(new Date(ws.find((w) => w.id === a.war_id).start_time).getTime() + ((a.attack_order * 7919) % 20) * 36e5).toISOString() })) });
    },
    historicoPontuacao: async (clan) => delay((X.hist ||= []).filter((h) => h.clan_tag === clan).sort((a, b) => b.periodo.localeCompare(a.periodo))),
    salvarHistorico: async (row) => { X.hist ||= []; X.hist = X.hist.filter((h) => !(h.clan_tag === row.clan_tag && h.modo === row.modo && h.periodo === row.periodo)); X.hist.push({ ...row, salvo_em: new Date().toISOString() }); return delay(1); },
    apagarHistorico: async (clan, modo, periodo) => { X.hist = (X.hist || []).filter((h) => !(h.clan_tag === clan && h.modo === modo && h.periodo === periodo)); return delay(1); },
    bonusPolicy: async (clan) => delay(X.policies.get(clan) || null),
    saveBonusPolicy: async (clan, policy) => { X.policies.set(clan, { clan_tag: clan, policy }); return delay(null); },
    cwlGroups: async (clan) => delay(clan === D.clans[0].tag || !clan ? [X.cwl()] : []),
    villageHistory: async () => delay([]),
    layouts: async () => delay(X.layouts.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))),
    createLayout: async (l) => { X.layouts.push({ id: crypto.randomUUID(), ...l, autor_email: "voce@exemplo.com", autor_nome: D.players[0].name, usos: 0, created_at: new Date().toISOString(), layout_votos: [] }); return delay(1); },
    voteLayout: async (id) => { const l = X.layouts.find((x) => x.id === id); const i = l.layout_votos.findIndex((v) => v.email === "voce@exemplo.com"); if (i >= 0) l.layout_votos.splice(i, 1); else l.layout_votos.push({ email: "voce@exemplo.com" }); return delay(i < 0); },
    useLayout: async (id) => { const l = X.layouts.find((x) => x.id === id); if (l) l.usos++; return delay(null); },
    deleteLayout: async (id) => { X.layouts = X.layouts.filter((x) => x.id !== id); return delay(null); },
    uploadLayoutImage: async (blob) => URL.createObjectURL(blob),
    me_email: () => "voce@exemplo.com",
    guides: async () => delay(X.guides),
    saveGuide: async (g) => { const i = X.guides.findIndex((x) => x.slug === g.slug); const row = { ...g, updated_at: new Date().toISOString() }; if (i >= 0) X.guides[i] = row; else X.guides.push(row); return delay(null); },
    deleteGuide: async (slug) => { X.guides = X.guides.filter((g) => g.slug !== slug); return delay(null); },
    chat: async () => delay(X.chat.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))),
    sendChat: async (body) => { X.chat.push({ id: Date.now(), email: "voce@exemplo.com", nome: D.players[0].name, body, created_at: new Date().toISOString() }); return delay(1); },
    deleteChat: async (id) => { X.chat = X.chat.filter((m) => String(m.id) !== String(id)); return delay(null); },
    sendFeedback: async (f) => { X.feedback.unshift({ id: crypto.randomUUID(), ...f, nome: "Você", created_at: new Date().toISOString(), resolvido: false }); return delay(null); },
    feedbackList: async () => delay(X.feedback),
    resolveFeedback: async (id) => { const f = X.feedback.find((x) => x.id === id); if (f) f.resolvido = true; return delay(null); },

    access: () => delay(access),
    addAccess: async (email, admin) => { access.push({ email, is_admin: !!admin, created_at: new Date().toISOString() }); return delay(null); },
    removeAccess: async (email) => { const i = access.findIndex((a) => a.email === email); if (i >= 0) access.splice(i, 1); return delay(null); },
    setAdmin: async (email, admin) => { const a = access.find((x) => x.email === email); if (a) a.is_admin = admin; return delay(null); },
  };
}

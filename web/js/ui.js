// Pequenos utilitários de interface
export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const nf = (d) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const n0 = (v) => (v == null || Number.isNaN(+v) ? "—" : nf(0).format(+v));
export const n1 = (v) => (v == null || Number.isNaN(+v) ? "—" : nf(1).format(+v));
export const n2 = (v) => (v == null || Number.isNaN(+v) ? "—" : nf(2).format(+v));
export const pct = (v, d = 0) => (v == null || Number.isNaN(+v) ? "—" : nf(d).format(+v) + "%");

export function dur(sec) {
  if (sec == null || Number.isNaN(+sec)) return "—";
  const s = Math.round(+sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function date(d, opts = { day: "2-digit", month: "short" }) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR", opts).replace(".", "");
}
export function dateTime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "");
}
export function ago(d) {
  if (!d) return "nunca";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

export const th = (lvl) => `<span class="th" title="Centro de Vila ${esc(lvl)}">CV${esc(lvl ?? "?")}</span>`;

export const TYPE_LABEL = { normal: "Normal", friendly: "Amistosa", cwl: "CWL" };
export const typeChip = (t) => `<span class="type ${esc(t)}">${TYPE_LABEL[t] || esc(t)}</span>`;

export const ROLE_LABEL = { leader: "Líder", coLeader: "Colíder", admin: "Ancião", member: "Membro" };

export const HERO_LABEL = {
  "Barbarian King": "Rei Bárbaro",
  "Archer Queen": "Rainha Arqueira",
  "Grand Warden": "Grande Guardião",
  "Royal Champion": "Campeã Real",
  "Minion Prince": "Príncipe Servo",
  "Battle Machine": "Máquina de Batalha",
  "Battle Copter": "Helicóptero de Batalha",
};
export const HERO_SHORT = {
  "Barbarian King": "RB", "Archer Queen": "RA", "Grand Warden": "GG", "Royal Champion": "CR", "Minion Prince": "PS",
};

export function result(w) {
  if (w.state === "preparation") return `<span class="res live">Preparação</span>`;
  if (w.state === "inWar") return `<span class="res live">Em batalha</span>`;
  const map = { win: "Vitória", lose: "Derrota", tie: "Empate" };
  return `<span class="res ${esc(w.result)}">${map[w.result] || "—"}</span>`;
}

export function starsHtml(n, max = 3) {
  let s = "";
  for (let i = 0; i < max; i++) s += i < n ? "★" : `<span class="off">★</span>`;
  return `<span class="stars" aria-label="${n} estrelas">${s}</span>`;
}

export function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

export const spinner = () => `<div class="spinner" role="status" aria-label="Carregando"></div>`;
export const empty = (title, sub = "") => `<div class="empty"><b>${esc(title)}</b>${esc(sub)}</div>`;

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  war: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 9M22 21a7 7 0 0 0-4-6.3"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2.5 2.5"/></svg>',
};

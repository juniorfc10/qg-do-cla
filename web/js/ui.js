// Pequenos utilitários de interface
import { nome, slug } from "./nomes.js";
export { nome };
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

export { NOMES as HERO_LABEL } from "./nomes.js";
export const HERO_SHORT = {
  "Barbarian King": "RB", "Archer Queen": "RA", "Grand Warden": "GG", "Royal Champion": "CR", "Minion Prince": "PS", "Dragon Duke": "DD",
};

/** Ícone da unidade (img/unidades/<slug>.webp). Sem imagem, mostra a inicial. builder=true para a vila do construtor. */
export function unitIcon(name, size = 28, builder = false) {
  const n = nome(name);
  const sl = slug(name);
  const file = builder && sl === "baby-dragon" ? "bb-baby-dragon" : sl;
  return `<span class="uico" style="width:${size}px;height:${size}px" title="${esc(n)}"><b>${esc(n.replace(/[^A-Za-zÀ-ú]/g, "").slice(0, 1))}</b><img src="img/unidades/${file}.webp" alt="" loading="lazy" onerror="this.remove()"></span>`;
}

/** Imagem do Centro de Vila. */
export function thImg(level, size = 64) {
  return `<span class="thimg" style="width:${size}px;height:${size}px"><b>CV${esc(level ?? "?")}</b><img src="img/cv/${esc(level)}.webp" alt="Centro de Vila ${esc(level)}" onerror="this.remove()"></span>`;
}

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
  tools: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M8 14h2M14 14h2M8 17h2"/></svg>',
  castle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V9l2-1V5h2v2h2V5h4v2h2V5h2v3l2 1v12zM10 21v-5a2 2 0 0 1 4 0v5M4 12h16"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  war: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 9M22 21a7 7 0 0 0-4-6.3"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2.5 2.5"/></svg>',
};

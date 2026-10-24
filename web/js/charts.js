// Gráficos em SVG puro (sem bibliotecas), com tooltip ao passar o dedo/mouse.
import { esc } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * p;
}

function setupTip(host) {
  let tip = host.querySelector(".tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "tip";
    host.appendChild(tip);
  }
  return {
    show(html, x, y) { tip.innerHTML = html; tip.style.left = x + "px"; tip.style.top = y + "px"; tip.classList.add("on"); },
    hide() { tip.classList.remove("on"); },
  };
}

function observe(host, draw) {
  draw();
  let last = host.clientWidth;
  const ro = new ResizeObserver(() => {
    if (Math.abs(host.clientWidth - last) > 4) { last = host.clientWidth; draw(); }
  });
  ro.observe(host);
}

/** Barras verticais. data: [{label, value, tip?, hl?}] */
export function barChart(host, data, { height = 220, fmt = (v) => v, valueLabels = true } = {}) {
  host.classList.add("chart");
  observe(host, () => {
    host.querySelector("svg")?.remove();
    const W = Math.max(host.clientWidth, 260), H = height;
    const m = { t: 18, r: 6, b: 26, l: 30 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = niceMax(Math.max(...data.map((d) => d.value), 0));
    const ticks = 4;
    const step = iw / Math.max(data.length, 1);
    const bw = Math.max(Math.min(step - 6, 46), 6);
    let s = `<svg xmlns="${NS}" width="${W}" height="${H}" role="img">`;
    for (let i = 0; i <= ticks; i++) {
      const v = (max / ticks) * i, y = m.t + ih - (v / max) * ih;
      s += `<line class="${i ? "gridline" : "axis"}" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/>`;
      s += `<text x="${m.l - 6}" y="${y + 3.5}" text-anchor="end">${esc(fmt(v))}</text>`;
    }
    data.forEach((d, i) => {
      const x = m.l + step * i + (step - bw) / 2;
      const h = (d.value / max) * ih, y = m.t + ih - h;
      const r = Math.min(4, bw / 2, h);
      // topo arredondado, base reta no eixo
      s += h > 0
        ? `<path class="mark${d.hl ? " hl" : ""}" d="M${x},${m.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${m.t + ih} Z"/>`
        : "";
      if (valueLabels && d.value > 0) s += `<text class="val" x="${x + bw / 2}" y="${y - 5}" text-anchor="middle">${esc(fmt(d.value))}</text>`;
      s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(step < 44 && d.short != null ? d.short : d.label)}</text>`;
      s += `<rect class="hit" data-i="${i}" x="${m.l + step * i}" y="${m.t}" width="${step}" height="${ih}"/>`;
    });
    s += "</svg>";
    host.insertAdjacentHTML("afterbegin", s);
    const tip = setupTip(host);
    host.querySelectorAll(".hit").forEach((el) => {
      const i = +el.dataset.i, d = data[i];
      const on = () => {
        const x = m.l + step * i + step / 2, y = m.t + ih - (d.value / max) * ih;
        tip.show(d.tip || `<b>${esc(d.label)}</b>: ${esc(fmt(d.value))}`, x, y);
      };
      el.addEventListener("pointerenter", on);
      el.addEventListener("pointerdown", on);
      el.addEventListener("pointerleave", tip.hide);
    });
  });
}

/** Linha no tempo. points: [{x: Date|string, y, tip?}] */
export function lineChart(host, points, { height = 200, fmt = (v) => v, xfmt } = {}) {
  host.classList.add("chart");
  const pts = points.map((p) => ({ ...p, x: new Date(p.x) })).sort((a, b) => a.x - b.x);
  xfmt = xfmt || ((d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }));
  observe(host, () => {
    host.querySelector("svg")?.remove();
    const W = Math.max(host.clientWidth, 260), H = height;
    const m = { t: 14, r: 12, b: 26, l: 42 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const ys = pts.map((p) => p.y);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; lo = Math.max(0, lo - pad); hi = hi + pad;
    const x0 = pts[0]?.x.getTime() ?? 0, x1 = pts[pts.length - 1]?.x.getTime() ?? 1;
    const sx = (d) => m.l + (x1 === x0 ? iw / 2 : ((d.getTime() - x0) / (x1 - x0)) * iw);
    const sy = (v) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
    let s = `<svg xmlns="${NS}" width="${W}" height="${H}" role="img">`;
    for (let i = 0; i <= 3; i++) {
      const v = lo + ((hi - lo) / 3) * i, y = sy(v);
      s += `<line class="${i ? "gridline" : "axis"}" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/>`;
      s += `<text x="${m.l - 6}" y="${y + 3.5}" text-anchor="end">${esc(fmt(v))}</text>`;
    }
    const nLabels = Math.min(pts.length, Math.max(2, Math.floor(iw / 70)));
    for (let i = 0; i < nLabels; i++) {
      const p = pts[Math.round((i * (pts.length - 1)) / Math.max(nLabels - 1, 1))];
      if (p) s += `<text x="${sx(p.x)}" y="${H - 8}" text-anchor="middle">${esc(xfmt(p.x))}</text>`;
    }
    if (pts.length) {
      s += `<path class="line" d="${pts.map((p, i) => `${i ? "L" : "M"}${sx(p.x)},${sy(p.y)}`).join(" ")}"/>`;
      const lastP = pts[pts.length - 1];
      s += `<circle class="dot" cx="${sx(lastP.x)}" cy="${sy(lastP.y)}" r="4.5"/>`;
    }
    s += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" style="display:none"/>`;
    s += `<circle class="dot cur" r="5" style="display:none"/>`;
    s += `<rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}"/>`;
    s += "</svg>";
    host.insertAdjacentHTML("afterbegin", s);
    const tip = setupTip(host);
    const svg = host.querySelector("svg"), cross = svg.querySelector(".cross"), cur = svg.querySelector(".cur");
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ev.clientX - r.left;
      let best = pts[0], bd = Infinity;
      for (const p of pts) { const d = Math.abs(sx(p.x) - px); if (d < bd) { bd = d; best = p; } }
      if (!best) return;
      const X = sx(best.x), Y = sy(best.y);
      cross.setAttribute("x1", X); cross.setAttribute("x2", X); cross.style.display = "";
      cur.setAttribute("cx", X); cur.setAttribute("cy", Y); cur.style.display = "";
      tip.show(best.tip || `<b>${esc(xfmt(best.x))}</b>: ${esc(fmt(best.y))}`, X, Y);
    };
    const hit = svg.querySelector(".hit");
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => { tip.hide(); cross.style.display = "none"; cur.style.display = "none"; });
  });
}

/** Barra empilhada horizontal (ex.: distribuição 0/1/2/3 estrelas). parts: [{value, color, label}] */
export function stackBar(parts) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const bar = parts.filter((p) => p.value > 0)
    .map((p) => `<i style="width:${(p.value / total) * 100}%;background:${p.color}" title="${esc(p.label)}: ${p.value}"></i>`).join("");
  const legend = parts.map((p) => `<span><i style="--c:${p.color}"></i>${esc(p.label)} · ${p.value} (${Math.round((p.value / total) * 100)}%)</span>`).join("");
  return `<div class="stackbar">${bar}</div><div class="legend">${legend}</div>`;
}

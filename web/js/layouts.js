// Layouts do clã: biblioteca de bases compartilhadas pelo link do jogo (Copiar link do layout).
import { api } from "./api.js";
import { esc, n0, empty, toast, thImg } from "./ui.js";

const TIPOS = [["guerra", "Guerra"], ["liga", "Liga de Clãs"], ["farm", "Farm"], ["trofeus", "Troféus"], ["outro", "Outro"]];
const TIPO = Object.fromEntries(TIPOS);
const st = { th: "todos", tipo: "todos", ordem: "votos", form: false };

async function copiar(texto, msg) {
  try { await navigator.clipboard.writeText(texto); toast(msg); }
  catch { const t = document.createElement("textarea"); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); toast(msg); }
}
/** Reduz a foto antes de enviar (até 1200 px, webp). */
async function reduzir(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b), "image/webp", 0.82));
}

export async function layouts(view, { me }) {
  let lista = await api.layouts().catch((e) => { toast(e.message); return []; });
  const eu = (api.me_email?.() || "").toLowerCase();
  const draw = () => {
    const ths = [...new Set(lista.map((l) => l.th))].sort((a, b) => b - a);
    const vis = lista.filter((l) => (st.th === "todos" || l.th === +st.th) && (st.tipo === "todos" || l.tipo === st.tipo))
      .sort((a, b) => st.ordem === "votos" ? (b.layout_votos?.length || 0) - (a.layout_votos?.length || 0) || b.usos - a.usos
        : st.ordem === "usos" ? b.usos - a.usos : b.created_at.localeCompare(a.created_at));
    view.innerHTML = `<div class="stack">
      <div class="topbar"><div><h1>Layouts do clã</h1><div class="sub">Bases testadas pelos membros. Toque em "Usar no jogo" e o Clash abre o layout pronto para copiar.</div></div>
        <button class="btn primary" id="novo">${st.form ? "Fechar" : "+ Compartilhar layout"}</button></div>
      ${st.form ? `<form class="card stack lay-form" id="lf">
        <div class="card-h"><h3>Novo layout</h3></div>
        <div class="field"><label>Link do layout</label><input class="input" name="link" required placeholder="https://link.clashofclans.com/pt?action=OpenLayout&id=…">
          <small>No jogo: Editor de Vila → escolha o layout → botão de compartilhar → "Copiar link".</small></div>
        <div class="lay-form-row">
          <div class="field"><label>Centro de Vila</label><select class="select" name="th">${Array.from({ length: 18 }, (_, i) => 18 - i).map((t) => `<option value="${t}" ${t === (me?.th || 17) ? "selected" : ""}>CV${t}</option>`).join("")}</select></div>
          <div class="field"><label>Tipo</label><select class="select" name="tipo">${TIPOS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
        </div>
        <div class="field"><label>Nome</label><input class="input" name="titulo" required maxlength="60" placeholder="Anti 3 estrelas com Águia no centro"></div>
        <div class="field"><label>Observação (opcional)</label><input class="input" name="notas" maxlength="300" placeholder="Segurou 2★ em 5 de 7 ataques na última Liga"></div>
        <div class="field"><label>Foto da base (opcional)</label><input type="file" name="foto" accept="image/*"><small>Um print da base ajuda a escolher.</small></div>
        <div><button class="btn primary">Compartilhar</button></div>
      </form>` : ""}
      <div class="filters">
        <div class="seg" id="fth"><button data-v="todos" class="${st.th === "todos" ? "on" : ""}">Todos os CVs</button>${ths.map((t) => `<button data-v="${t}" class="${String(st.th) === String(t) ? "on" : ""}">CV${t}</button>`).join("")}</div>
        <div class="seg" id="ftipo"><button data-v="todos" class="${st.tipo === "todos" ? "on" : ""}">Todos</button>${TIPOS.map(([k, l]) => `<button data-v="${k}" class="${st.tipo === k ? "on" : ""}">${l}</button>`).join("")}</div>
        <select class="select" id="ford" style="width:auto"><option value="votos" ${st.ordem === "votos" ? "selected" : ""}>Mais votados</option><option value="usos" ${st.ordem === "usos" ? "selected" : ""}>Mais usados</option><option value="novos" ${st.ordem === "novos" ? "selected" : ""}>Mais novos</option></select>
      </div>
      ${vis.length ? `<div class="lay-grid">${vis.map((l) => {
        const votos = l.layout_votos?.length || 0, votei = l.layout_votos?.some((v) => v.email?.toLowerCase() === eu);
        const meu = (l.autor_email || "").toLowerCase() === eu;
        return `<article class="lay-card">
          <div class="lay-img">${l.imagem ? `<img src="${esc(l.imagem)}" alt="Foto do layout ${esc(l.titulo)}" loading="lazy">` : `<div class="lay-sem">${thImg(l.th, 72)}</div>`}
            <span class="lay-th">CV${l.th}</span><span class="lay-tipo t-${esc(l.tipo)}">${esc(TIPO[l.tipo] || l.tipo)}</span></div>
          <div class="lay-body"><b class="lay-titulo">${esc(l.titulo)}</b>
            <div class="lay-autor">por ${esc(l.autor_nome || "membro")} · ${new Date(l.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</div>
            ${l.notas ? `<p class="lay-notas">${esc(l.notas)}</p>` : ""}
            <div class="lay-stats"><span title="votos">★ ${n0(votos)}</span><span title="vezes usado">⬇ ${n0(l.usos)}</span></div>
            <div class="lay-acoes"><a class="btn primary sm" href="${esc(l.link)}" target="_blank" rel="noopener" data-usar="${esc(l.id)}">Usar no jogo</a>
              <button class="btn sm" data-share="${esc(l.id)}">Compartilhar</button>
              <button class="btn sm ${votei ? "on" : "ghost"}" data-voto="${esc(l.id)}" aria-pressed="${votei}">${votei ? "★ Votado" : "☆ Votar"}</button>
              ${meu || me?.admin ? `<button class="btn sm danger" data-del="${esc(l.id)}" aria-label="Apagar layout">Apagar</button>` : ""}</div>
          </div></article>`;
      }).join("")}</div>` : empty("Nenhum layout ainda", lista.length ? " Nenhum com esses filtros." : " Compartilhe a primeira base do clã.")}
    </div>`;

    view.querySelector("#novo").addEventListener("click", () => { st.form = !st.form; draw(); });
    view.querySelectorAll("#fth button").forEach((b) => b.addEventListener("click", () => { st.th = b.dataset.v; draw(); }));
    view.querySelectorAll("#ftipo button").forEach((b) => b.addEventListener("click", () => { st.tipo = b.dataset.v; draw(); }));
    view.querySelector("#ford").addEventListener("change", (e) => { st.ordem = e.target.value; draw(); });
    view.querySelectorAll("[data-usar]").forEach((a) => a.addEventListener("click", () => { api.useLayout(a.dataset.usar); const l = lista.find((x) => x.id === a.dataset.usar); if (l) l.usos++; }));
    view.querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => {
      const l = lista.find((x) => x.id === b.dataset.share);
      copiar(`🏰 *${l.titulo}* — CV${l.th} (${TIPO[l.tipo] || l.tipo})\n${l.notas ? l.notas + "\n" : ""}Abra no celular para copiar no jogo:\n${l.link}`, "Link copiado! É só colar no grupo.");
    }));
    view.querySelectorAll("[data-voto]").forEach((b) => b.addEventListener("click", async () => {
      try { await api.voteLayout(b.dataset.voto); lista = await api.layouts(); draw(); } catch (e) { toast(e.message); }
    }));
    view.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Apagar este layout?")) return;
      try { await api.deleteLayout(b.dataset.del); lista = lista.filter((x) => x.id !== b.dataset.del); draw(); } catch (e) { toast(e.message); }
    }));
    view.querySelector("#lf")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), bt = e.target.querySelector("button");
      const link = String(f.get("link") || "").trim();
      if (!/^https:\/\/link\.clashofclans\.com\//i.test(link)) { toast("Cole o link copiado no jogo (começa com https://link.clashofclans.com/)"); return; }
      bt.disabled = true; bt.textContent = "Enviando…";
      try {
        let imagem = null;
        const foto = f.get("foto");
        if (foto && foto.size) imagem = await api.uploadLayoutImage(await reduzir(foto)).catch((err) => { toast(err.message + " — salvando sem foto"); return null; });
        await api.createLayout({ th: +f.get("th"), tipo: f.get("tipo"), titulo: String(f.get("titulo")).trim(), link, notas: String(f.get("notas") || "").trim(), imagem });
        toast("Layout compartilhado com o clã");
        st.form = false; lista = await api.layouts(); draw();
      } catch (err) { toast(err.message); bt.disabled = false; bt.textContent = "Compartilhar"; }
    });
  };
  draw();
}

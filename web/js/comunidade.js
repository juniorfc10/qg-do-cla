// Ferramentas (hub), Guias, Taverna (chat do clã), Feedback e Ajustes.
import { api } from "./api.js";
import { esc, empty, toast, date, nome } from "./ui.js";
import { EQUIP_TIER } from "./conta.js";

// ---------------------------------------------------------------------------
// Hub de ferramentas
// ---------------------------------------------------------------------------
const TOOLS = [
  ["#/analise", "📊", "Análise da conta", "Prontidão para guerra, rush, força, prioridade de melhorias e tempo para maximizar — de qualquer tag."],
  ["#/planejador", "🗺️", "Planejador de melhorias", "Monte a fila de evoluções e veja quando cada uma fica pronta."],
  ["#/equipamentos", "🛡️", "Equipamentos de herói", "Todos os níveis numa tela, marcos e onde usar o Minério Estelar."],
  ["#/comparar", "⚖️", "Comparar vilas", "Duas vilas lado a lado, unidade por unidade."],
  ["#/plano-guerra", "⚔️", "Plano de guerra", "Alvos Espelho/Hit-Down, contagem regressiva, alertas e texto pro WhatsApp."],
  ["#/cwl", "🏅", "Liga de Clãs (CWL Intel)", "Classificação, medalhas, chance de promoção e pontos fracos dos adversários."],
  ["#/cwl-bonus", "🎖️", "Bônus da Liga", "Pesos ajustáveis (estrelas, CV acima, espelho, cedo, perdidos) e quem recebe as medalhas."],
  ["#/layouts", "🗺️", "Layouts do clã", "Bases compartilhadas pelo link do jogo: abra e copie direto no Clash."],
  ["#/vila", "🏰", "Progresso da vila", "Importe o JSON da vila para ver construções, defesas e muros."],
  ["#/guias", "📘", "Guias", "Ordem de melhorias, estratégia de CWL e de guerra, tier list de equipamentos."],
  ["#/taverna", "🍺", "Taverna", "Chat do clã dentro do app."],
  ["#/feedback", "💬", "Feedback", "Achou um erro ou tem uma ideia? Manda aqui."],
  ["#/ajustes", "⚙️", "Ajustes", "Regras de pontuação da Liga e das guerras, lembrete da vila e preferências."],
];
export async function ferramentas(view, { me }) {
  const withTag = (h) => (["#/planejador", "#/equipamentos"].includes(h) ? (me?.tag ? `${h}/${encodeURIComponent(me.tag)}` : "#/analise") : h === "#/comparar" ? `#/comparar/${encodeURIComponent(me?.tag || "-")}/-` : h);
  view.innerHTML = `<div class="stack">
    <div class="topbar"><div><h1>Ferramentas</h1><div class="sub">Tudo para planejar a vila, a guerra e a Liga</div></div></div>
    <div class="tools-grid">${TOOLS.map(([h, ico, t, d]) => `<a class="tool card" href="${withTag(h)}"><span class="tool-ico">${ico}</span><b>${esc(t)}</b><span class="muted">${esc(d)}</span></a>`).join("")}</div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Guias (texto padrão do app; o admin pode reescrever qualquer um)
// ---------------------------------------------------------------------------
const tierTxt = () => {
  const groups = { S: EQUIP_TIER.S, A: EQUIP_TIER.A };
  return `Sugestão inicial do app para ordenar os equipamentos (usada no "Onde usar o Minério Estelar"). O meta muda a cada atualização — os líderes podem ajustar este guia.\n\n`
    + Object.entries(groups).map(([t, l]) => `## Tier ${t}\n${l.map((n) => `- ${nome(n)}`).join("\n")}`).join("\n\n")
    + `\n\n## Tier B\n- Os demais equipamentos: bons em situações específicas.\n\n## Como gastar o minério\n- Minério Estelar só vai nos épicos: escolha 1 ou 2 épicos que você usa em guerra e leve-os de marco em marco (níveis 3, 6, 9, 12…).\n- A cada 3 níveis o equipamento dá um salto (é o nível que pede Minério Reluzente) — evoluir até o marco vale mais que espalhar níveis.\n- Não espalhe minério em equipamento que você não usa.`;
};
export const GUIAS = [
  { slug: "ordem-cv18", titulo: "Ordem de melhorias (CV18 e qualquer CV)", resumo: "O que evoluir primeiro ao subir de CV", conteudo:
`## Assim que subir de CV
- Laboratório primeiro: ele nunca pode ficar parado.
- Casa dos Heróis e o primeiro nível dos heróis: herói parado é o maior atraso de uma conta.
- Acampamentos, Fábrica de Feitiços e Castelo do Clã: mais exército = ataques melhores na hora.
- Ferreiro e Casa dos Pets, se o CV liberou níveis novos.

## Defesas
- Construções novas do CV (elas dão muito poder e contam no peso).
- Defesas-chave: Artilharia Águia, Monólito, Torre Inferno, Dispersora, Torre de Feitiços, Torre Multi-Engrenagem, Defesa Aérea.
- Depois o resto das defesas; recursos e armadilhas com o que sobrar de construtor.
- Muros com o excedente de ouro e elixir.

## Laboratório
- O exército que você usa em guerra vem primeiro.
- Feitiços principais (Fúria, Congelamento, Invisibilidade, Terremoto, Retorno).
- Máquina de cerco que você usa.

## Regra de ouro
- Construtores, laboratório e pets nunca ociosos.
- Não suba de CV com heróis muito abaixo do máximo — é o que mais pesa no rush.` },
  { slug: "estrategia-cwl", titulo: "Estratégia de CWL", resumo: "Escalação, alvos, medalhas e bônus", conteudo:
`## Escalação
- Escale quem vai atacar todo dia: ataque perdido na Liga custa estrelas e medalhas.
- CV mais baixo vai para o fim do mapa.
- Use a página "Liga de Clãs" para ver os pontos fracos do adversário do dia.

## Alvos
- Regra do clã: espelho, a não ser que combinem troca de alvo antes.
- Quem tem vila mais forte que o espelho pode subir; quem está mais fraco desce para garantir 3★.
- Ataque cedo: deixa tempo para os líderes corrigirem o plano.

## Medalhas
- Cada jogador escalado ganha as medalhas da posição do clã.
- Com 8 estrelas ou mais na Liga você leva 100%; abaixo disso, 20% + 10% por estrela.
- Cada guerra vencida dá +10 estrelas na classificação e mais um bônus para distribuir.

## Bônus
- Os bônus vão para quem mais contribuiu (estrelas, ataques feitos, regularidade). A fila fica na página Bônus.` },
  { slug: "estrategia-guerra", titulo: "Estratégia de guerra", resumo: "Espelho, Hit-Down e o 2º ataque", conteudo:
`## Espelho
- Cada um ataca o seu número no mapa (#1 no #1, #2 no #2…). Simples e justo.

## Hit-Down
- Cada atacante pega a base mais forte que ele consegue 3★ — normalmente do mesmo CV ou um abaixo.
- Os mais fortes ficam com o topo do mapa; quem é mais fraco ataca mais embaixo.

## Segundo ataque (guerra normal)
- Primeiro ataque no alvo combinado.
- Segundo ataque: limpeza — pegue as bases que ainda não caíram com 3★ (veja "Alvos prioritários" no Plano de guerra).
- Nunca deixe ataque sem usar: até 1 estrela pode decidir a guerra.

## Antes de atacar
- Veja o CC inimigo, a posição do Rei/Rainha e as armadilhas prováveis.
- Ensaie em amistosa se a base for difícil.` },
  { slug: "tier-equipamentos", titulo: "Tier list de equipamentos", resumo: "Quais equipamentos priorizar", conteudo: null },
  { slug: "tempo-max", titulo: "Tempo para maximizar", resumo: "Como o app calcula e como acelerar", conteudo:
`## Como o app calcula
- Soma o tempo de cada melhoria que falta até o máximo do seu CV.
- Laboratório e Casa dos Pets fazem uma coisa por vez; os heróis dividem os construtores.
- Com a vila importada (JSON), as construções e defesas também entram.

## Os três cenários
- Sem gastar (F2P): tempo puro + 15% de tempo ocioso (ninguém consegue manter tudo ocupado 100% do tempo).
- Passe de Ouro: 20% mais rápido em construção e pesquisa.
- Com gemas e itens: metade do tempo, usando poções, livros e martelos.

## Como acelerar
- Use as poções de construtor e de pesquisa na hora de dormir de todo mundo (várias melhorias longas ao mesmo tempo).
- Livros e martelos nas melhorias mais longas (heróis e defesas grandes).
- O Ajudante de Laboratório e o Aprendiz de Construtor devem trabalhar todo dia.` },
  { slug: "base-rushada", titulo: "Base rushada: como consertar", resumo: "Saiu de CV cedo demais? Faça assim", conteudo:
`## O que é rush
- É ter unidades ou defesas abaixo do máximo do CV anterior. A análise da conta mostra o índice e o que está atrasado.

## Como consertar
- Heróis primeiro: são o que mais pesa no ataque e no índice de rush.
- Laboratório focado no exército de guerra, não em tudo.
- Defesas principais antes das construções de recurso.
- Não suba de CV de novo até o índice de rush ficar abaixo de 10%.` },
];
function render(md) {
  const out = [];
  let list = null;
  for (const raw of String(md || "").split("\n")) {
    const l = raw.trim();
    if (l.startsWith("- ")) { if (!list) { list = []; } list.push(`<li>${esc(l.slice(2))}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (!l) continue;
    if (l.startsWith("## ")) out.push(`<h3>${esc(l.slice(3))}</h3>`);
    else out.push(`<p>${esc(l)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}
async function allGuides() {
  const custom = await api.guides?.().catch(() => []) || [];
  const by = new Map(custom.map((g) => [g.slug, g]));
  const base = GUIAS.map((g) => ({ ...g, conteudo: g.conteudo ?? tierTxt(), ...(by.get(g.slug) || {}), custom: by.has(g.slug) }));
  for (const g of custom) if (!GUIAS.some((x) => x.slug === g.slug)) base.push({ ...g, custom: true });
  return base;
}
const canLead = async (me) => !!me?.admin || (me?.tag ? ["leader", "coLeader"].includes((await api.player(me.tag).catch(() => null))?.role) : false);
export async function guias(view, { me }) {
  const [list, lead] = await Promise.all([allGuides(), canLead(me)]);
  me = { ...me, admin: lead };
  view.innerHTML = `<div class="stack">
    <div class="topbar"><div><h1>Guias</h1><div class="sub">Estratégia e evolução — os líderes podem editar para combinar com as regras do clã</div></div>
      ${me?.admin ? `<a class="btn sm" href="#/guias/novo">+ Novo guia</a>` : ""}</div>
    <div class="tools-grid">${list.map((g) => `<a class="tool card" href="#/guias/${encodeURIComponent(g.slug)}"><span class="tool-ico">📘</span><b>${esc(g.titulo)}</b><span class="muted">${esc(g.resumo || "")}</span></a>`).join("")}</div>
  </div>`;
}
export async function guia(view, { params: [slug], me }) {
  const [list, lead] = await Promise.all([allGuides(), canLead(me)]);
  me = { ...me, admin: lead };
  let g = list.find((x) => x.slug === slug);
  if (!g && slug === "novo" && me?.admin) g = { slug: "", titulo: "", resumo: "", conteudo: "", novo: true };
  if (!g) { view.innerHTML = empty("Guia não encontrado"); return; }
  const show = (edit) => {
    view.innerHTML = `<div class="stack">
      <div><a class="muted" href="#/guias" style="font-size:13px">← Guias</a></div>
      ${edit ? `<div class="card stack">
        <div class="field"><label>Título</label><input class="input" id="gt" value="${esc(g.titulo)}"></div>
        <div class="field"><label>Resumo</label><input class="input" id="gr" value="${esc(g.resumo || "")}"></div>
        <div class="field"><label>Texto</label><textarea class="input" id="gc" rows="18" style="font:13px/1.5 var(--font)">${esc(g.conteudo || "")}</textarea>
          <small>"## " no começo da linha vira título; "- " vira item de lista.</small></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="gs">Salvar</button><button class="btn ghost" id="gx">Cancelar</button>
          ${g.custom && GUIAS.some((x) => x.slug === g.slug) ? `<button class="btn danger" id="gd">Voltar ao texto padrão</button>` : g.custom ? `<button class="btn danger" id="gd">Apagar guia</button>` : ""}</div>
      </div>` : `<div class="card guide">
        <div class="card-h"><h2 style="margin:0">${esc(g.titulo)}</h2>${me?.admin ? `<button class="btn sm" id="ge">Editar</button>` : ""}</div>
        ${render(g.conteudo)}
        ${g.updated_at ? `<div class="muted" style="font-size:12px;margin-top:12px">Editado em ${date(g.updated_at, { day: "2-digit", month: "short", year: "numeric" })}</div>` : ""}
      </div>`}</div>`;
    view.querySelector("#ge")?.addEventListener("click", () => show(true));
    view.querySelector("#gx")?.addEventListener("click", () => (g.novo ? (location.hash = "#/guias") : show(false)));
    view.querySelector("#gs")?.addEventListener("click", async () => {
      const titulo = view.querySelector("#gt").value.trim();
      if (!titulo) { toast("Dê um título"); return; }
      const s = g.slug || titulo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
      try {
        await api.saveGuide({ slug: s, titulo, resumo: view.querySelector("#gr").value.trim(), conteudo: view.querySelector("#gc").value });
        toast("Guia salvo");
        location.hash = `#/guias/${encodeURIComponent(s)}`;
        if (s === slug) guia(view, { params: [s], me });
      } catch (e) { toast("Não salvou: " + e.message); }
    });
    view.querySelector("#gd")?.addEventListener("click", async () => {
      if (!confirm("Tem certeza?")) return;
      try { await api.deleteGuide(g.slug); toast("Feito"); location.hash = "#/guias"; } catch (e) { toast("Não deu: " + e.message); }
    });
  };
  show(!!g.novo);
}

// ---------------------------------------------------------------------------
// Taverna: chat do clã
// ---------------------------------------------------------------------------
let poll = null;
export async function taverna(view, { me }) {
  clearInterval(poll);
  let msgs = await api.chat().catch(() => []);
  const fmt = (d) => { const x = new Date(d); return Date.now() - x < 864e5 ? x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : x.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) + " " + x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };
  const mine = (m) => (m.email || "").toLowerCase() === (me?.email || "").toLowerCase();
  const list = () => msgs.length ? msgs.slice().reverse().map((m) => `<div class="msg ${mine(m) ? "me" : ""}">
      <div class="msg-h"><b>${esc(m.nome || "Membro")}</b><span class="muted">${fmt(m.created_at)}</span>${me?.admin || mine(m) ? `<button class="icon-btn sm" data-del="${m.id}" aria-label="Apagar">✕</button>` : ""}</div>
      <div class="msg-b">${esc(m.body)}</div></div>`).join("") : empty("Ninguém falou nada ainda", " Puxa o assunto!");
  view.innerHTML = `<div class="stack">
    <div class="topbar"><div><h1>Taverna</h1><div class="sub">Chat do clã · só quem está no QG vê</div></div></div>
    <div class="card chat"><div class="chat-list" id="cl">${list()}</div>
      <form class="chat-form" id="cf"><input class="input" id="ci" maxlength="500" placeholder="Escreva uma mensagem…" autocomplete="off"><button class="btn primary">Enviar</button></form></div>
  </div>`;
  const cl = view.querySelector("#cl");
  const redraw = () => { cl.innerHTML = list(); cl.scrollTop = cl.scrollHeight; bindDel(); };
  const bindDel = () => cl.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    try { await api.deleteChat(b.dataset.del); msgs = msgs.filter((m) => String(m.id) !== b.dataset.del); redraw(); } catch (e) { toast("Não deu: " + e.message); }
  }));
  redraw();
  view.querySelector("#cf").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = view.querySelector("#ci"), body = inp.value.trim();
    if (!body) return;
    inp.value = "";
    try { await api.sendChat(body); msgs = await api.chat(); redraw(); }
    catch (err) { inp.value = body; toast("Não enviou: " + err.message); }
  });
  const h = location.hash;
  poll = setInterval(async () => {
    if (location.hash !== h) { clearInterval(poll); return; }
    if (document.hidden) return;
    const n = await api.chat().catch(() => null);
    if (n && (n[0]?.id !== msgs[0]?.id || n.length !== msgs.length)) { msgs = n; redraw(); }
  }, 8000);
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------
const FB = [["bug", "Erro (bug)"], ["ideia", "Ideia / pedido"], ["dado", "Dado errado"], ["elogio", "Elogio"], ["outro", "Outro"]];
export async function feedback(view, { me }) {
  const list = me?.admin ? await api.feedbackList?.().catch(() => []) || [] : [];
  view.innerHTML = `<div class="stack">
    <div class="topbar"><div><h1>Feedback</h1><div class="sub">Achou um erro, um dado estranho ou tem uma ideia? Conta pra gente.</div></div></div>
    <form class="card stack" id="ff" style="max-width:620px">
      <div class="chips" id="ft">${FB.map(([k, l], i) => `<button type="button" class="chip ${i === 0 ? "on" : ""}" data-t="${k}">${l}</button>`).join("")}</div>
      <textarea class="input" id="fm" rows="5" maxlength="2000" placeholder="Descreva com detalhes (qual tela, qual jogador…)"></textarea>
      <div><button class="btn primary">Enviar</button></div>
    </form>
    ${me?.admin ? `<div class="card"><div class="card-h"><h3>Recebidos</h3><span class="hint">${list.length}</span></div>
      ${list.length ? `<div class="list">${list.map((f) => `<div class="row"><div class="grow"><div class="title"><span class="type ${f.resolvido ? "normal" : "cwl"}">${esc((FB.find(([k]) => k === f.tipo) || [, f.tipo])[1])}</span> ${esc(f.nome || f.email || "")}</div>
        <div class="sub" style="white-space:pre-wrap">${esc(f.mensagem)}</div><div class="sub">${date(f.created_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</div></div>
        ${f.resolvido ? `<span class="good-txt">resolvido</span>` : `<button class="btn sm" data-ok="${esc(f.id)}">Resolvido</button>`}</div>`).join("")}</div>` : empty("Nada ainda")}</div>` : ""}
  </div>`;
  let tipo = "bug";
  view.querySelectorAll("#ft .chip").forEach((b) => b.addEventListener("click", () => { tipo = b.dataset.t; view.querySelectorAll("#ft .chip").forEach((x) => x.classList.toggle("on", x === b)); }));
  view.querySelector("#ff").addEventListener("submit", async (e) => {
    e.preventDefault();
    const m = view.querySelector("#fm").value.trim();
    if (m.length < 5) { toast("Escreva um pouco mais"); return; }
    try { await api.sendFeedback({ tipo, mensagem: m }); view.querySelector("#fm").value = ""; toast("Valeu! Recebido."); }
    catch (err) { toast("Não enviou: " + err.message); }
  });
  view.querySelectorAll("[data-ok]").forEach((b) => b.addEventListener("click", async () => {
    try { await api.resolveFeedback(b.dataset.ok); feedback(view, { me }); } catch (err) { toast(err.message); }
  }));
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------
export const LKEY = "qg.lembrete.vila";
export function reminderDays() { try { return { semanal: 7, quinzenal: 15, mensal: 30 }[localStorage.getItem(LKEY) || "semanal"] || 0; } catch { return 7; } }
export async function ajustes(view, { me }) {
  let cur = "semanal"; try { cur = localStorage.getItem(LKEY) || "semanal"; } catch { /* */ }
  const vex = me?.tag ? await api.village(me.tag).catch(() => null) : null;
  view.innerHTML = `<div class="stack">
    <div class="topbar"><div><h1>Ajustes</h1><div class="sub">Regras do clã e preferências deste aparelho</div></div></div>
    <div class="card stack" style="max-width:620px">
      <div class="card-h"><h3>Regras de pontuação</h3><span class="hint">valem para todo o clã</span></div>
      <div class="muted" style="font-size:13px">Defina o que pesa mais (aproveitamento, participação, estrelas, triplas, CV acima, ataques perdidos). A Liga e as guerras normais têm regras separadas. ${me?.admin ? "" : "Só líder, colíder e admin mudam; os outros membros só veem."}</div>
      <div class="regras-btns">
        <a class="btn primary" href="#/cwl-bonus/liga">🏅 Regras da Liga</a>
        <a class="btn" href="#/cwl-bonus/normal">⚔️ Regras das guerras normais</a>
      </div>
    </div>
    <div class="card stack" style="max-width:620px">
      <div class="card-h"><h3>Lembrete para atualizar a vila</h3></div>
      <div class="muted" style="font-size:13px">Construções, defesas e muros só entram na análise pela exportação da vila (JSON). O app avisa quando a sua estiver velha.</div>
      <div class="seg" id="lr">${[["semanal", "Semanal"], ["quinzenal", "Quinzenal"], ["mensal", "Mensal"], ["nunca", "Desligado"]].map(([k, l]) => `<button data-k="${k}" class="${k === cur ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="muted" style="font-size:13px">${me?.tag ? (vex ? `Sua última exportação: <b>${date(vex.exported_at, { day: "2-digit", month: "short", year: "numeric" })}</b> · <a href="#/vila">atualizar agora</a>` : `Você ainda não importou a vila · <a href="#/vila">importar</a>`) : "Vincule sua vila em Minha conta para usar o lembrete."}</div>
    </div>
    <div class="card stack" style="max-width:620px">
      <div class="card-h"><h3>Aparência</h3></div>
      <div class="seg">${[["vila", "Vila (jogo)"], ["guerra", "Noite de guerra"], ["light", "Claro"], ["dark", "Escuro"], ["clash", "Pergaminho"]].map(([k, l]) => `<button data-set-theme="${k}" class="${(document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="muted" style="font-size:12.5px">O tema Clash imita os menus do jogo: pergaminho, madeira e botões dourados. Vale só para este aparelho.</div>
    </div>
    <div class="card stack" style="max-width:620px">
      <div class="card-h"><h3>Conta</h3></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="#/conta">Minha conta</a><a class="btn ghost" href="#/feedback">Mandar feedback</a></div>
    </div>
  </div>`;
  view.querySelectorAll("#lr button").forEach((b) => b.addEventListener("click", () => {
    try { localStorage.setItem(LKEY, b.dataset.k); } catch { /* */ }
    view.querySelectorAll("#lr button").forEach((x) => x.classList.toggle("on", x === b));
    toast("Salvo");
  }));
}

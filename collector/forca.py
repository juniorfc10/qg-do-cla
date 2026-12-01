"""Força de uma vila a partir do que a API do jogo mostra (heróis, laboratório, pets e equipamentos).

força (0-100) = quanto a vila está perto do máximo do próprio CV, com pesos:
    heróis 45% · laboratório (tropas, feitiços e máquinas de cerco) 35% · pets 10% · equipamentos equipados 10%
CV efetivo = em que CV uma vila "no máximo" teria a mesma força. Ex.: um CV19 com heróis e laboratório
de CV17 maxado fica com CV efetivo ~17.
Construções, defesas e muros não aparecem na API, então não entram na conta.
"""
import json
import os

PESOS = {"herois": 0.45, "lab": 0.35, "pets": 0.10, "equip": 0.10}
_CAT = None


def _catalogo():
    global _CAT
    if _CAT is None:
        caminho = os.path.join(os.path.dirname(__file__), "..", "web", "data", "catalogo.json")
        with open(caminho, encoding="utf-8") as f:
            cat = json.load(f)
        grupos = {"herois": {}, "lab": {}, "pets": {}, "equip": {}}
        for e in cat.values():
            if e.get("b") != "home":
                continue
            g = {"heroes": "herois", "troops": "lab", "spells": "lab", "siege-machines": "lab",
                 "pets": "pets", "hero-equipment": "equip"}.get(e.get("c"))
            if g:
                grupos[g][e["n"]] = e["lv"]
        _CAT = grupos
    return _CAT


def _cap(lv, th):
    m = 0
    for linha in lv:
        nivel, req = linha[0], linha[1]
        if req is None or req <= th:
            m = max(m, nivel)
    return m


def _niveis(p):
    """nome -> nível, por grupo, só vila principal."""
    casa = lambda xs: {x.get("name"): x.get("level") or 0 for x in xs or [] if x.get("village", "home") == "home"}
    herois = casa(p.get("heroes"))
    lab = {**casa(p.get("troops")), **casa(p.get("spells"))}
    equipados = {}
    for h in p.get("heroes") or []:
        for e in h.get("equipment") or []:
            equipados[e.get("name")] = e.get("level") or 0
    return {"herois": herois, "lab": lab, "pets": lab, "equip": equipados}


def _forca_em(niveis, th_base, th_ref):
    """Força de um conjunto de níveis comparado ao máximo do CV th_base, limitando cada item ao máximo de th_ref."""
    cat = _catalogo()
    total, det = 0.0, {}
    for g, peso in PESOS.items():
        itens = cat[g]
        if g == "equip":
            nomes = [n for n in niveis["equip"] if n in itens]  # só o que está equipado
        else:
            nomes = list(itens)
        soma = alvo = 0
        for n in nomes:
            cap = _cap(itens[n], th_base)
            if not cap:
                continue
            alvo += cap
            soma += min(niveis[g].get(n, 0), _cap(itens[n], th_ref), cap)
        if alvo:
            det[g] = soma / alvo * 100
            total += peso * det[g]
        else:
            det[g] = None
            total += peso * 100  # grupo que ainda não existe nesse CV não pesa contra
    return total, det


def calcular(p):
    """Recebe o perfil da API (/players/{tag}) e devolve (forca, cv_efetivo, detalhe)."""
    th = p.get("townHallLevel") or 0
    if not th:
        return None, None, {}
    niveis = _niveis(p)
    forca, det = _forca_em(niveis, th, 99)
    # CV efetivo: o maior CV t cuja versão "maxada" (limitada ao CV t) não passa da força desta vila
    efetivo = 1.0
    anterior = None
    for t in range(1, th + 1):
        maxado_t = sum(PESOS[g] * 100 for g in PESOS) if t == th else _forca_maxado(th, t)
        if forca >= maxado_t - 1e-6:
            efetivo, anterior = float(t), maxado_t
        else:
            if anterior is not None and maxado_t > anterior:
                efetivo = (t - 1) + (forca - anterior) / (maxado_t - anterior)
            break
    det = {k: (round(v, 1) if v is not None else None) for k, v in det.items()}
    return round(forca, 1), round(min(efetivo, th), 1), det


_MAXADO = {}


def _forca_maxado(th_base, t):
    """Força (no CV th_base) de uma conta com tudo no máximo do CV t."""
    chave = (th_base, t)
    if chave not in _MAXADO:
        cat = _catalogo()
        niveis = {g: {n: _cap(lv, t) for n, lv in cat[g].items()} for g in PESOS}
        # equipamentos: considera os mesmos itens equipáveis no máximo de t
        _MAXADO[chave] = _forca_em_todos(niveis, th_base, t)
    return _MAXADO[chave]


def _forca_em_todos(niveis, th_base, t):
    cat = _catalogo()
    total = 0.0
    for g, peso in PESOS.items():
        soma = alvo = 0
        for n, lv in cat[g].items():
            cap = _cap(lv, th_base)
            if not cap:
                continue
            alvo += cap
            soma += min(niveis[g].get(n, 0), cap)
        total += peso * (soma / alvo * 100 if alvo else 100)
    return total

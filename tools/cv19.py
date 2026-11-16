"""Acrescenta ao web/data/catalogo.json os níveis novos do CV19 (atualização de novembro de 2026).

A fonte do catálogo (clash-of-clans-data) ainda não traz o CV19. Este script completa o catálogo com os
novos níveis máximos já publicados; tempo e custo ficam vazios (null) até a fonte ser atualizada.
Rode de novo depois de gerar o catálogo (python tools/gerar_catalogo.py ...): ele só acrescenta o que falta.
    python tools/cv19.py
"""
import json, os

OUT = os.path.join(os.path.dirname(__file__), "..", "web", "data", "catalogo.json")
TH = 19

# nome (como no catálogo/API) -> novo nível máximo no CV19
NOVOS = {
    # heróis
    "Barbarian King": 115, "Archer Queen": 115, "Minion Prince": 100, "Grand Warden": 90, "Royal Champion": 60, "Dragon Duke": 30,
    # tropas de elixir
    "Barbarian": 14, "Archer": 15, "Giant": 15, "Goblin": 11, "Wall Breaker": 15, "Balloon": 14, "Wizard": 15, "Healer": 12,
    "Dragon": 14, "P.E.K.K.A": 14, "Baby Dragon": 13, "Miner": 13, "Electro Dragon": 10, "Yeti": 9, "Dragon Rider": 7,
    "Electro Titan": 6, "Root Rider": 5, "Thrower": 5, "Meteor Golem": 4,
    # tropas de elixir negro
    "Minion": 15, "Hog Rider": 16, "Valkyrie": 13, "Golem": 16, "Witch": 9, "Lava Hound": 9, "Bowler": 11, "Headhunter": 5,
    "Druid": 7, "Ruin Witch": 5,
    # feitiços
    "Lightning Spell": 14, "Healing Spell": 13, "Totem Spell": 5, "Poison Spell": 13, "Haste Spell": 8, "Bat Spell": 9,
    # máquinas de cerco e guardiões
    "Flame Flinger": 6, "Smasher": 10,
    # defesas, armadilhas e muros
    "Air Defense": 17, "Hidden Tesla": 18, "X-Bow": 14, "Multi-Archer Tower": 5, "Multi-Gear Tower": 4, "Ricochet Cannon": 5,
    "Builder's Hut": 9, "Air Bomb": 14, "Skeleton Trap": 6, "Spring Trap": 14, "Wall": 20,
    # construções
    "Clan Castle": 15, "Laboratory": 17, "Hero Hall": 13, "Spell Factory": 10,
    "Gold Storage": 20, "Elixir Storage": 20, "Dark Elixir Storage": 14,
}
# quantidade no CV19 quando muda em relação ao CV18
QTD = {"Air Defense": 5, "Spring Trap": 10, "Wall": 350}
# Centro de Vila 19: 27 milhões de ouro, 13 dias
CV = (19, None, 13 * 86400, 27_000_000, "g")


def main():
    cat = json.load(open(OUT, encoding="utf-8"))
    home = {}
    for k, e in cat.items():
        if e.get("b") == "home":
            home.setdefault(e["n"], (k, e))
    feitos, faltam = [], []
    for nome, novo in NOVOS.items():
        if nome not in home:
            faltam.append(nome); continue
        k, e = home[nome]
        # o maior número de nível (algumas defesas têm entradas de supercarga no fim da lista)
        ultimo = max(e["lv"], key=lambda l: (l[0], l[1] or 0))
        res = ultimo[4] if len(ultimo) > 4 else ""
        add = 0
        for lv in range(ultimo[0] + 1, novo + 1):
            e["lv"].append([lv, TH, None, 0, res]); add += 1
        if e.get("q") and e["q"][-1][0] < TH:
            e["q"].append([TH, QTD.get(nome, e["q"][-1][1])])
        if add: feitos.append(f"{nome} +{add}")
    # Centro de Vila
    cv = cat.get("1000001")
    if cv and cv["lv"][-1][0] < 19:
        cv["lv"].append(list(CV)); feitos.append("Town Hall 19")
    # quantidades por CV das demais construções: CV19 repete o CV18
    for e in cat.values():
        if e.get("b") == "home" and e.get("q") and e["q"][-1][0] == 18:
            e["q"].append([TH, QTD.get(e["n"], e["q"][-1][1])])
    json.dump(cat, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("acrescentado:", ", ".join(feitos) or "nada (já estava)")
    if faltam: print("não encontrados no catálogo:", ", ".join(faltam))


if __name__ == "__main__":
    main()

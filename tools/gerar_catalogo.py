"""Gera web/data/catalogo.json a partir de github.com/chiefpansancolt/clash-of-clans-data (MIT).

Para cada item com código do jogo (dataId): nome, categoria, níveis com o CV necessário e o tempo
de melhoria (segundos), e quantos podem existir por CV. Uso:
    python tools/gerar_catalogo.py <pasta-do-repositorio-de-dados>
"""
import json, os, sys, glob

src = sys.argv[1] if len(sys.argv) > 1 else "clash-of-clans-data"
D = os.path.join(src, "data")
out = os.path.join(os.path.dirname(__file__), "..", "web", "data", "catalogo.json")


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def secs(t):
    if not isinstance(t, dict):
        return 0
    return int(t.get("days", 0)) * 86400 + int(t.get("hours", 0)) * 3600 + int(t.get("minutes", 0)) * 60 + int(t.get("seconds", 0))


def hall_map(path, req="townHallRequired"):
    try:
        return {l["level"]: l.get(req) for l in load(path)["levels"]}
    except FileNotFoundError:
        return {}


hero_hall = hall_map(f"{D}/home/army-buildings/hero-hall.json")
blacksmith = hall_map(f"{D}/home/army-buildings/blacksmith.json")
pet_house = hall_map(f"{D}/home/army-buildings/pet-house.json")
lab = hall_map(f"{D}/home/army-buildings/laboratory.json")
star_lab = hall_map(f"{D}/builder/army-buildings/star-laboratory.json", "builderHallRequired")

# recurso: g = ouro, e = elixir, d = elixir negro, b = ouro do construtor, x = elixir do construtor
RES = {"Gold": "g", "Elixir": "e", "Dark Elixir": "d", "Builder Gold": "b", "Builder Elixir": "x"}

cat = {}
for p in sorted(glob.glob(f"{D}/home/**/*.json", recursive=True) + glob.glob(f"{D}/builder/**/*.json", recursive=True)):
    try:
        d = load(p)
    except Exception:
        continue
    if not isinstance(d, dict) or not d.get("dataId") or not d.get("levels"):
        continue
    rel = os.path.relpath(p, D).split(os.sep)
    base, category = rel[0], rel[1]
    levels = []
    for l in d["levels"]:
        lv = l.get("level")
        req = l.get("townHallRequired") or l.get("builderHallRequired") or l.get("builderHallLevelRequired")
        if req is None and l.get("heroHallLevelRequired") is not None:
            req = hero_hall.get(l["heroHallLevelRequired"])
        if req is None and l.get("blacksmithLevelRequired") is not None:
            req = blacksmith.get(l["blacksmithLevelRequired"])
        if req is None and l.get("petHouseLevelRequired") is not None:
            req = pet_house.get(l["petHouseLevelRequired"])
        if req is None and l.get("laboratoryRequired") is not None:
            req = lab.get(l["laboratoryRequired"])
        if req is None and l.get("starLabRequired") is not None:
            req = star_lab.get(l["starLabRequired"])
        t = secs(l.get("buildTime") or l.get("upgradeTime") or l.get("researchTime"))
        row = [lv, req, t]
        if category == "hero-equipment":
            # minérios: brilhante, reluzente, estelar
            row += [int(l.get("upgradeShinyOre") or 0), int(l.get("upgradeGlowingOre") or 0), int(l.get("upgradeStarryOre") or 0)]
        else:
            cost = l.get("buildCost") or l.get("upgradeCost") or l.get("researchCost") or 0
            res = l.get("buildCostResource") or l.get("upgradeCostResource") or l.get("researchCostResource") or ""
            row += [int(cost or 0), RES.get(res, "")]
        levels.append(row)
    per = d.get("availablePerTownHall") or d.get("availablePerBuilderHall")
    cnt = [[x.get("townHallLevel") or x.get("builderHallLevel"), x.get("count")] for x in per] if per else None
    e = {"s": d.get("id"), "n": d.get("name"), "b": base, "c": category, "lv": levels}
    if cnt:
        e["q"] = cnt
    if d.get("rarity"):
        e["ra"] = d["rarity"]
    if d.get("hero"):
        e["h"] = d["hero"]
    cat[str(d["dataId"])] = e

with open(out, "w", encoding="utf-8") as f:
    json.dump(cat, f, ensure_ascii=False, separators=(",", ":"))
print(f"{len(cat)} itens -> {os.path.normpath(out)} ({os.path.getsize(out) // 1024} KB)")

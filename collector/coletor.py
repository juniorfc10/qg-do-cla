"""
QG do Clã — coletor de dados do Clash of Clans.

Roda de hora em hora (GitHub Actions). A cada execução:
  * guerra atual (normal ou amistosa), CWL e registro de guerras
  * jogadores, níveis e foto diária — só se a última coleta completa
    tiver mais de FULL_EVERY_HOURS horas (padrão 20)

Variáveis de ambiente:
  CLAN_TAGS           tags dos clãs separadas por vírgula, ex: #2PP0JCQ8L,#9QLYV2R0
                      (o primeiro é o principal; CLAN_TAG sozinho também funciona)
  DATABASE_URL        string de conexão do Supabase (pooler, porta 6543 ou 5432)
  Para acessar a API, UMA destas opções:
    COC_EMAIL + COC_PASSWORD   conta do developer.clashofclans.com
                                (cria/renova a chave para o IP atual sozinho)
    COC_API_TOKEN              chave fixa (só funciona se o IP não mudar)
  Opcionais:
    COC_API_BASE        padrão https://api.clashofclans.com/v1
                        (proxy RoyaleAPI: https://cocproxy.royaleapi.dev/v1)
    FULL_EVERY_HOURS    padrão 20
    FORCE_FULL=1        força a coleta completa de jogadores
"""

from __future__ import annotations

import base64
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import requests

import forca as forca_mod

UTC = timezone.utc
DEV_SITE = "https://developer.clashofclans.com"
KEY_NAME = "qg-do-cla-coletor"
PROXY_BASE = "https://cocproxy.royaleapi.dev/v1"
PROXY_IP = "45.79.218.79"
PROXY_KEY_NAME = "qg-do-cla-proxy"
# Padrão: proxy da RoyaleAPI (IP fixo, chave fixa). COC_DIRECT=1 volta para a API direta.
PROXY_MODE = os.getenv("COC_DIRECT") != "1"
UA = {"User-Agent": "qg-do-cla-coletor/1.0"}


def log(msg: str) -> None:
    print(f"[{datetime.now(UTC):%H:%M:%S}] {msg}", flush=True)


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------

def enc(tag: str) -> str:
    tag = tag.strip().upper()
    if not tag.startswith("#"):
        tag = "#" + tag
    return quote(tag, safe="")


TAG_CHARS = set("0289PYLQGRJCUV")


def norm_tag(tag: str) -> str:
    """Limpa a tag: maiúsculas, O vira 0 e remove qualquer caractere que não existe em tags
    (espaços, aspas, dois-pontos, caracteres invisíveis copiados de sites)."""
    tag = (tag or "").upper().replace("O", "0")
    clean = "".join(ch for ch in tag if ch in TAG_CHARS)
    return "#" + clean if clean else ""


def parse_time(s: str | None) -> datetime | None:
    if not s:
        return None
    for fmt in ("%Y%m%dT%H%M%S.%fZ", "%Y%m%dT%H%M%SZ"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=UTC)
        except ValueError:
            pass
    return None


def icon(obj: dict | None, size: str = "medium") -> str | None:
    if not obj:
        return None
    urls = obj.get("badgeUrls") or obj.get("iconUrls") or {}
    return urls.get(size) or urls.get("small") or urls.get("large")


def result_of(our_stars, our_destr, opp_stars, opp_destr, state) -> str | None:
    if state != "warEnded":
        return None
    if our_stars != opp_stars:
        return "win" if our_stars > opp_stars else "lose"
    if round(our_destr or 0, 2) != round(opp_destr or 0, 2):
        return "win" if (our_destr or 0) > (opp_destr or 0) else "lose"
    return "tie"


# ---------------------------------------------------------------------------
# Chave da API — criada para o IP atual a cada execução
# ---------------------------------------------------------------------------

def public_ip() -> str | None:
    for url in ("https://api.ipify.org", "https://ifconfig.me/ip", "https://checkip.amazonaws.com"):
        try:
            r = requests.get(url, timeout=10, headers=UA)
            if r.ok and r.text.strip():
                return r.text.strip()
        except requests.RequestException:
            continue
    return None


def ip_from_dev_token(token: str | None) -> str | None:
    """O token de login do site de dev traz o IP de origem dentro do JWT."""
    if not token:
        return None
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload))
        for lim in data.get("limits", []):
            cidrs = lim.get("cidrs") or []
            if cidrs:
                return cidrs[0].split("/")[0]
    except Exception:
        return None
    return None


def get_api_token() -> str:
    direct = os.getenv("COC_API_TOKEN")
    email, password = os.getenv("COC_EMAIL"), os.getenv("COC_PASSWORD")
    if not (email and password):
        if direct:
            return direct
        sys.exit("Defina COC_EMAIL e COC_PASSWORD (ou COC_API_TOKEN).")

    s = requests.Session()
    s.headers.update(UA)
    r = s.post(f"{DEV_SITE}/api/login", json={"email": email, "password": password}, timeout=20)
    if r.status_code != 200:
        sys.exit(f"Falha no login do developer.clashofclans.com ({r.status_code}). Confira e-mail e senha.")

    keys = s.post(f"{DEV_SITE}/api/apikey/list", json={}, timeout=20).json().get("keys", [])

    # Pelo proxy da RoyaleAPI o IP é sempre o mesmo: uma chave fixa, sem criar chave nova a cada coleta
    if PROXY_MODE:
        for k in keys:
            if k.get("name") == PROXY_KEY_NAME and PROXY_IP in (k.get("cidrRanges") or []):
                return k["key"]
        if len(keys) >= 10:
            sys.exit("A conta de dev já tem 10 chaves. Apague alguma no site para criar a do proxy.")
        r = s.post(f"{DEV_SITE}/api/apikey/create", json={"name": PROXY_KEY_NAME, "description": "Coletor via proxy RoyaleAPI",
                   "cidrRanges": [PROXY_IP], "scopes": ["clash"]}, timeout=20)
        data = r.json()
        if r.status_code != 200 or "key" not in data:
            sys.exit(f"Não consegui criar a chave do proxy: {r.status_code} {data}")
        return data["key"]["key"]

    ip = public_ip() or ip_from_dev_token(r.json().get("temporaryAPIToken"))
    if not ip:
        sys.exit("Não consegui descobrir o IP público desta máquina.")
    log(f"IP desta execução: {ip}")

    for k in keys:
        if k.get("name") == KEY_NAME and ip in (k.get("cidrRanges") or []):
            log("Reaproveitando chave já existente para este IP.")
            return k["key"]

    # Remove chaves antigas do coletor (IPs de execuções anteriores)
    ours = [k for k in keys if k.get("name") == KEY_NAME]
    for k in ours:
        s.post(f"{DEV_SITE}/api/apikey/revoke", json={"id": k["id"]}, timeout=20)
    remaining = len(keys) - len(ours)
    if remaining >= 10:
        sys.exit("A conta de dev já tem 10 chaves de outros usos. Apague alguma no site para o coletor poder criar a dele.")

    r = s.post(
        f"{DEV_SITE}/api/apikey/create",
        json={
            "name": KEY_NAME,
            "description": f"Criada automaticamente em {datetime.now(UTC):%Y-%m-%d %H:%M} UTC",
            "cidrRanges": [ip],
            "scopes": ["clash"],
        },
        timeout=20,
    )
    data = r.json()
    if r.status_code != 200 or "key" not in data:
        sys.exit(f"Não consegui criar a chave da API: {data}")
    log("Chave da API criada para este IP.")
    return data["key"]["key"]


# ---------------------------------------------------------------------------
# Cliente da API
# ---------------------------------------------------------------------------

class CocApi:
    def __init__(self, token: str, base: str):
        self.base = base.rstrip("/")
        self.falhas = 0
        self.puladas = 0
        self.inicio = time.monotonic()
        self.orcamento = float(os.getenv("COC_TIME_BUDGET", "200"))
        self.s = requests.Session()
        self.s.headers.update({"Authorization": f"Bearer {token}", "Accept": "application/json", **UA})

    def get(self, path: str) -> tuple[int, dict]:
        # Com a API lenta, cada coleta tem um limite de tempo: o que não deu para buscar fica para a próxima
        if time.monotonic() - self.inicio > self.orcamento:
            self.puladas += 1
            return 0, {}
        # A API da Supercell às vezes demora ou cai por alguns segundos: tenta de novo em vez de derrubar a coleta
        status = 0
        for attempt in range(2):
            try:
                r = self.s.get(f"{self.base}{path}", timeout=(6, 12))
            except requests.RequestException as e:
                self.falhas += 1
                print(f"::warning title=API lenta::{path.split('?')[0]} sem resposta ({type(e).__name__}), tentativa {attempt + 1}", flush=True)
                time.sleep(2 * (attempt + 1))
                continue
            status = r.status_code
            if status == 429 or status >= 500:
                time.sleep(2 ** attempt)
                continue
            try:
                return status, r.json()
            except ValueError:
                return status, {}
        return status, {}


# ---------------------------------------------------------------------------
# Banco
# ---------------------------------------------------------------------------

def connect():
    import psycopg

    url = os.getenv("DATABASE_URL")
    if not url:
        sys.exit("Defina DATABASE_URL.")
    # prepare_threshold=None: necessário com o pooler do Supabase (modo transaction)
    return psycopg.connect(url, autocommit=False, prepare_threshold=None)


# ---------------------------------------------------------------------------
# Guerras
# ---------------------------------------------------------------------------

def classify(war: dict) -> tuple[str, bool]:
    """Retorna (tipo, confirmado). A API não diz diretamente se é amistosa."""
    wt = str(war.get("warType") or "").lower()
    if "friend" in wt:
        return "friendly", True
    if wt in ("random", "regular", "normal"):
        return "normal", True
    if wt == "cwl":
        return "cwl", True

    if (war.get("attacksPerMember") or 2) == 1:
        return "friendly", True  # guerra normal é sempre 2 ataques
    prep, start, end = (parse_time(war.get(k)) for k in ("preparationStartTime", "startTime", "endTime"))
    if prep and start and end:
        prep_h = (start - prep).total_seconds() / 3600
        battle_h = (end - start).total_seconds() / 3600
        if abs(prep_h - 23) > 0.1 or abs(battle_h - 24) > 0.1:
            return "friendly", True  # amistosa com tempos personalizados
    return "normal", False  # provável normal — confirmado depois pelo registro de guerras


def war_rows(war_id: str, war: dict, our_tag: str, war_type: str, confirmed: bool,
             cwl_season: str | None = None, cwl_round: int | None = None):
    """Monta as linhas de wars, war_members e war_attacks com o NOSSO clã sempre como 'clan'."""
    a, b = war.get("clan", {}), war.get("opponent", {})
    ours, opp = (a, b) if norm_tag(a.get("tag", "")) == our_tag else (b, a)
    state = war.get("state")
    apm = war.get("attacksPerMember") or (1 if war_type == "cwl" else 2)

    th = {m["tag"]: m.get("townhallLevel") for side in (ours, opp) for m in side.get("members", [])}
    pos = {m["tag"]: m.get("mapPosition") for side in (ours, opp) for m in side.get("members", [])}

    w = {
        "id": war_id,
        "war_type": war_type,
        "type_confirmed": confirmed,
        "state": state,
        "team_size": war.get("teamSize"),
        "attacks_per_member": apm,
        "preparation_start": parse_time(war.get("preparationStartTime")),
        "start_time": parse_time(war.get("startTime")),
        "end_time": parse_time(war.get("endTime")),
        "clan_tag": ours.get("tag"),
        "clan_name": ours.get("name"),
        "clan_stars": ours.get("stars"),
        "clan_destruction": ours.get("destructionPercentage"),
        "clan_attacks": ours.get("attacks"),
        "opponent_tag": opp.get("tag"),
        "opponent_name": opp.get("name"),
        "opponent_badge": icon(opp),
        "opponent_stars": opp.get("stars"),
        "opponent_destruction": opp.get("destructionPercentage"),
        "opponent_attacks": opp.get("attacks"),
        "result": result_of(ours.get("stars"), ours.get("destructionPercentage"),
                            opp.get("stars"), opp.get("destructionPercentage"), state),
        "cwl_season": cwl_season,
        "cwl_round": cwl_round,
        "battle_modifier": war.get("battleModifier"),
    }

    members, attacks = [], []
    for side_name, side in (("clan", ours), ("opponent", opp)):
        for m in side.get("members", []):
            atks = m.get("attacks") or []
            members.append({
                "war_id": war_id, "player_tag": m["tag"], "side": side_name, "name": m.get("name"),
                "th_level": m.get("townhallLevel"), "map_position": m.get("mapPosition"),
                "attacks_used": len(atks),
            })
            for at in atks:
                attacks.append({
                    "war_id": war_id, "attack_order": at.get("order") or 0, "side": side_name,
                    "attacker_tag": at["attackerTag"], "defender_tag": at["defenderTag"],
                    "attacker_th": th.get(at["attackerTag"]), "defender_th": th.get(at["defenderTag"]),
                    "attacker_pos": pos.get(at["attackerTag"]), "defender_pos": pos.get(at["defenderTag"]),
                    "stars": at.get("stars"), "destruction": at.get("destructionPercentage"),
                    "duration": at.get("duration"),
                })
    return w, members, attacks


def save_war(cur, w: dict, members: list[dict], attacks: list[dict]) -> None:
    cols = list(w.keys())
    updates = ", ".join(f"{c} = excluded.{c}" for c in cols if c not in ("id",))
    # Não rebaixa um tipo já confirmado pelo registro de guerras
    updates = updates.replace(
        "war_type = excluded.war_type",
        "war_type = case when wars.type_confirmed and not excluded.type_confirmed then wars.war_type else excluded.war_type end",
    ).replace(
        "type_confirmed = excluded.type_confirmed",
        "type_confirmed = wars.type_confirmed or excluded.type_confirmed",
    )
    cur.execute(
        f"insert into wars ({', '.join(cols)}, updated_at) values ({', '.join(['%s'] * len(cols))}, now()) "
        f"on conflict (id) do update set {updates}, updated_at = now()",
        [w[c] for c in cols],
    )
    if members:
        cur.executemany(
            "insert into war_members (war_id, player_tag, side, name, th_level, map_position, attacks_used) "
            "values (%(war_id)s, %(player_tag)s, %(side)s, %(name)s, %(th_level)s, %(map_position)s, %(attacks_used)s) "
            "on conflict (war_id, player_tag) do update set name = excluded.name, th_level = excluded.th_level, "
            "map_position = excluded.map_position, attacks_used = excluded.attacks_used, side = excluded.side",
            members,
        )
    if attacks:
        cur.executemany(
            "insert into war_attacks (war_id, attack_order, side, attacker_tag, defender_tag, attacker_th, defender_th, "
            "attacker_pos, defender_pos, stars, destruction, duration) values (%(war_id)s, %(attack_order)s, %(side)s, "
            "%(attacker_tag)s, %(defender_tag)s, %(attacker_th)s, %(defender_th)s, %(attacker_pos)s, %(defender_pos)s, "
            "%(stars)s, %(destruction)s, %(duration)s) on conflict (war_id, attack_order, attacker_tag) do update set "
            "stars = excluded.stars, destruction = excluded.destruction, duration = excluded.duration, "
            "defender_tag = excluded.defender_tag",
            attacks,
        )


def collect_current_war(api: CocApi, cur, clan_tag: str) -> str:
    code, war = api.get(f"/clans/{enc(clan_tag)}/currentwar")
    if code == 403:
        return "registro de guerras privado (deixe público no jogo)"
    if code != 200:
        return f"guerra atual: erro {code} {war.get('reason', '')}"
    state = war.get("state")
    if state in (None, "notInWar") or not war.get("preparationStartTime"):
        return "sem guerra no momento"
    sides = {norm_tag(war.get("clan", {}).get("tag", "")), norm_tag(war.get("opponent", {}).get("tag", ""))}
    if clan_tag not in sides:
        return "guerra atual não pertence ao clã (ignorada)"
    if norm_tag(war.get("clan", {}).get("tag", "")) != clan_tag:
        war = {**war, "clan": war.get("opponent", {}), "opponent": war.get("clan", {})}
    opp_tag = war.get("opponent", {}).get("tag") or "?"
    war_id = f"{clan_tag}|{opp_tag}|{war['preparationStartTime']}"
    wtype, confirmed = classify(war)
    w, m, a = war_rows(war_id, war, clan_tag, wtype, confirmed)
    save_war(cur, w, m, a)
    return f"guerra {wtype} vs {w['opponent_name']} ({state}): {len(a)} ataques salvos"


def _slim_side(side: dict) -> dict:
    return {
        "tag": side.get("tag"), "name": side.get("name"), "badge": icon(side, "small"),
        "stars": side.get("stars"), "destr": side.get("destructionPercentage"), "attacks": side.get("attacks"),
        "m": [{"tag": m.get("tag"), "name": m.get("name"), "th": m.get("townhallLevel"), "pos": m.get("mapPosition"),
               "atk": [{"d": a.get("defenderTag"), "s": a.get("stars"), "p": a.get("destructionPercentage"), "t": a.get("duration")}
                       for a in (m.get("attacks") or [])]}
              for m in side.get("members") or []],
    }


def collect_cwl(api: CocApi, cur, clan_tag: str) -> str:
    code, group = api.get(f"/clans/{enc(clan_tag)}/currentwar/leaguegroup")
    if code != 200 or not group.get("rounds"):
        return "sem CWL ativa"
    season = group.get("season")
    cur.execute("select id from wars where war_type = 'cwl' and cwl_season = %s and state = 'warEnded'", (season,))
    done = {r[0] for r in cur.fetchall()}
    # grupo inteiro (8 clãs, todas as guerras de todas as rodadas) para a classificação e o CWL Intel
    group_wars = {}
    forca_grupo = {}
    try:
        with cur.connection.transaction():  # savepoint: se a tabela não existir, não perde o resto
            cur.execute("select data from cwl_groups where season = %s and clan_tag = %s", (season, clan_tag))
            row = cur.fetchone()
        old = row[0] if row else None
        if isinstance(old, str):
            old = json.loads(old)
        group_wars = dict((old or {}).get("wars") or {})
        # força já calculada de cada vila do grupo (calcula uma vez por temporada)
        for c in (old or {}).get("clans") or []:
            for m in c.get("members") or []:
                if m.get("f") is not None and m.get("th"):
                    forca_grupo[(m.get("tag"), m.get("th"))] = (m["f"], m.get("cv"), m.get("d"))
    except Exception:
        pass
    saved = 0
    for i, rnd in enumerate(group["rounds"], start=1):
        for wt in rnd.get("warTags", []):
            if not wt or wt == "#0":
                continue
            ours_done = wt in done
            if group_wars.get(wt, {}).get("state") == "warEnded" and (ours_done or clan_tag not in group_wars[wt].get("tags", [])):
                continue
            c, war = api.get(f"/clanwarleagues/wars/{enc(wt)}")
            if c != 200:
                continue
            tags = [norm_tag(war.get("clan", {}).get("tag", "")), norm_tag(war.get("opponent", {}).get("tag", ""))]
            group_wars[wt] = {"r": i, "state": war.get("state"), "tags": tags, "size": war.get("teamSize"),
                              "prep": war.get("preparationStartTime"), "start": war.get("startTime"), "end": war.get("endTime"),
                              "a": _slim_side(war.get("clan", {})), "b": _slim_side(war.get("opponent", {}))}
            if clan_tag in tags and not ours_done:
                w, m, a = war_rows(wt, war, clan_tag, "cwl", True, season, i)
                save_war(cur, w, m, a)
                saved += 1
    # força de cada vila dos 8 clãs (heróis, laboratório, pets e equipamentos), no máximo 60 novas por rodada do coletor
    novas = 0
    for c in group.get("clans") or []:
        for m in c.get("members") or []:
            chave = (m.get("tag"), m.get("townHallLevel"))
            if chave in forca_grupo or novas >= 60:
                continue
            code, pl = api.get(f"/players/{enc(m.get('tag'))}")
            novas += 1
            if code == 200:
                f, cv, det = forca_mod.calcular(pl)
                if f is not None:
                    forca_grupo[chave] = (f, cv, det)

    def membro(m):
        x = {"tag": m.get("tag"), "name": m.get("name"), "th": m.get("townHallLevel")}
        fg = forca_grupo.get((m.get("tag"), m.get("townHallLevel")))
        if fg:
            x["f"], x["cv"], x["d"] = fg
        return x

    clans = [{"tag": c.get("tag"), "name": c.get("name"), "badge": icon(c, "small"), "level": c.get("clanLevel"),
              "members": [membro(m) for m in c.get("members") or []]}
             for c in group.get("clans") or []]
    try:
        cur.execute("select war_league from clan where tag = %s", (clan_tag,))
        lg = (cur.fetchone() or [None])[0]
        with cur.connection.transaction():
            cur.execute(
              "insert into cwl_groups (season, clan_tag, league, state, data, updated_at) values (%s, %s, %s, %s, %s, now()) "
              "on conflict (season, clan_tag) do update set league = coalesce(cwl_groups.league, excluded.league), "
              "state = excluded.state, data = excluded.data, updated_at = now()",
              (season, clan_tag, lg, group.get("state"), json.dumps({"clans": clans, "wars": group_wars, "rounds": len(group["rounds"])})),
            )
    except Exception as e:  # tabela ainda não criada: não derruba a coleta das guerras
        log(f"cwl_groups: {e}")
    return f"CWL {season}: {saved} guerra(s) nossa(s), {len(group_wars)} do grupo, força de {len(forca_grupo)} vilas (+{novas})"


# ---------------------------------------------------------------------------
# Busca de qualquer tag (pedida no app, em "Análise da conta")
# ---------------------------------------------------------------------------

def collect_forca(api: CocApi, cur) -> str:
    """Força e CV efetivo de cada vila (nossa e do adversário) das guerras em preparação ou em batalha.
    Busca só quem ainda não tem, então cada vila é consultada uma vez por guerra."""
    try:
        with cur.connection.transaction():
            cur.execute(
                "select wm.war_id, wm.player_tag from war_members wm join wars w on w.id = wm.war_id "
                "where w.state in ('preparation', 'inWar') and wm.forca is null "
                "order by w.start_time nulls last, wm.side desc, wm.map_position limit 120")
            pend = cur.fetchall()
    except Exception:
        return "força: colunas ausentes"
    ok = 0
    vistos = {}
    for war_id, tag in pend:
        if tag not in vistos:
            code, p = api.get(f"/players/{enc(tag)}")
            vistos[tag] = forca_mod.calcular(p) if code == 200 else None
        r = vistos[tag]
        if not r or r[0] is None:
            continue
        f, cv, det = r
        cur.execute("update war_members set forca = %s, cv_efetivo = %s, forca_det = %s where war_id = %s and player_tag = %s",
                    (f, cv, json.dumps(det), war_id, tag))
        ok += 1
    return f"força das vilas: {ok}/{len(pend)}" if pend else "força das vilas: em dia"


def collect_lookups(api: CocApi, cur) -> str:
    try:
        with cur.connection.transaction():
            cur.execute("select tag from tag_lookups where status = 'pendente' order by requested_at limit 15")
            tags = [r[0] for r in cur.fetchall()]
    except Exception:
        return "buscas: tabela ausente"
    ok = 0
    for t in tags:
        code, p = api.get(f"/players/{enc(t)}")
        if code == 404:
            cur.execute("update tag_lookups set status = 'erro', message = 'Tag não encontrada no jogo', updated_at = now() where tag = %s", (t,))
            continue
        if code != 200:
            continue
        clan = p.get("clan") or {}
        data = {
            "tag": p.get("tag"), "name": p.get("name"), "role": p.get("role"), "th_level": p.get("townHallLevel"),
            "th_weapon": p.get("townHallWeaponLevel"), "exp_level": p.get("expLevel"), "trophies": p.get("trophies"),
            "war_stars": p.get("warStars"), "builder_hall": p.get("builderHallLevel"),
            "clan_tag": clan.get("tag"), "clan_name": clan.get("name"),
            "heroes": home(p.get("heroes")), "troops": home(p.get("troops")), "spells": home(p.get("spells")),
            "equipment": [{"name": e.get("name"), "level": e.get("level"), "max": e.get("maxLevel")}
                          for e in p.get("heroEquipment") or [] if e.get("village", "home") == "home"],
            "builder_heroes": home(p.get("heroes"), "builderBase"), "builder_troops": home(p.get("troops"), "builderBase"),
        }
        cur.execute("update tag_lookups set status = 'ok', message = null, data = %s, updated_at = now() where tag = %s", (json.dumps(data), t))
        ok += 1
    return f"buscas de tag: {ok}/{len(tags)}" if tags else "sem buscas de tag"


def reconcile_warlog(api: CocApi, cur, clan_tag: str) -> str:
    """Confirma se guerras 'provavelmente normais' entraram no registro (normal) ou não (amistosa)."""
    code, data = api.get(f"/clans/{enc(clan_tag)}/warlog?limit=30")
    items = data.get("items", []) if code == 200 else []
    closed = close_stale_wars(cur, clan_tag, items)
    if code != 200:
        return f"registro de guerras indisponível · {closed} guerra(s) encerrada(s)"
    log_keys = {(it.get("opponent", {}).get("tag"), parse_time(it.get("endTime"))) for it in items}
    latest = max((parse_time(it.get("endTime")) for it in items if it.get("endTime")), default=None)

    cur.execute("select id, opponent_tag, end_time from wars where war_type <> 'cwl' and not type_confirmed and state = 'warEnded'")
    changed = 0
    for wid, opp, end in cur.fetchall():
        if (opp, end) in log_keys:
            cur.execute("update wars set war_type = 'normal', type_confirmed = true where id = %s", (wid,))
            changed += 1
        elif latest and end and end <= latest:
            cur.execute("update wars set war_type = 'friendly', type_confirmed = true where id = %s", (wid,))
            changed += 1
    return f"registro de guerras: {changed} tipo(s) confirmado(s), {closed} guerra(s) encerrada(s)"


def close_stale_wars(cur, clan_tag: str, log_items: list) -> int:
    """Guerras que terminaram enquanto o coletor não estava olhando (API fora, nova guerra já começou)
    ficavam 'Em batalha' para sempre. Fecha pelo registro de guerras; se não estiver lá (amistosa),
    fecha com o último placar visto."""
    by_key = {}
    for it in log_items:
        opp = (it.get("opponent") or {}).get("tag")
        by_key[(opp, parse_time(it.get("endTime")))] = it
    cur.execute("""select id, opponent_tag, end_time, clan_stars, clan_destruction, opponent_stars, opponent_destruction
                   from wars where clan_tag = %s and war_type <> 'cwl' and state in ('inWar', 'preparation')
                     and end_time < now() - interval '10 minutes'""", (clan_tag,))
    n = 0
    for wid, opp, end, cs, cd, os_, od in cur.fetchall():
        it = by_key.get((opp, end))
        if it:
            c, o = it.get("clan") or {}, it.get("opponent") or {}
            cs, cd, os_, od = c.get("stars", cs), c.get("destructionPercentage", cd), o.get("stars", os_), o.get("destructionPercentage", od)
            res = {"win": "win", "lose": "lose", "tie": "tie"}.get(it.get("result")) or result_of(cs or 0, cd, os_ or 0, od, "warEnded")
            cur.execute("""update wars set state = 'warEnded', result = %s, clan_stars = %s, clan_destruction = %s,
                             opponent_stars = %s, opponent_destruction = %s, war_type = 'normal', type_confirmed = true
                           where id = %s""", (res, cs, cd, os_, od, wid))
        else:
            cur.execute("update wars set state = 'warEnded', result = %s where id = %s",
                        (result_of(cs or 0, cd, os_ or 0, od, "warEnded"), wid))
        n += 1
    return n


# ---------------------------------------------------------------------------
# Clã e jogadores
# ---------------------------------------------------------------------------

def collect_clan(api: CocApi, cur, clan_tag: str, position: int = 0) -> dict:
    code, c = api.get(f"/clans/{enc(clan_tag)}")
    if code == 404:
        raise LookupError(f"clã {clan_tag} não existe — confira a tag no secret CLAN_TAGS")
    if code != 200:
        raise RuntimeError(f"não consegui ler o clã {clan_tag}: {code} {c.get('reason', '')}")
    cur.execute(
        """insert into clan (tag, name, description, badge_url, clan_level, members, war_league, capital_league,
             war_wins, war_losses, war_ties, war_win_streak, is_war_log_public, clan_points, updated_at)
           values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
           on conflict (tag) do update set name=excluded.name, description=excluded.description,
             badge_url=excluded.badge_url, clan_level=excluded.clan_level, members=excluded.members,
             war_league=excluded.war_league, capital_league=excluded.capital_league, war_wins=excluded.war_wins,
             war_losses=excluded.war_losses, war_ties=excluded.war_ties, war_win_streak=excluded.war_win_streak,
             is_war_log_public=excluded.is_war_log_public, clan_points=excluded.clan_points, updated_at=now()""",
        (c.get("tag"), c.get("name"), c.get("description"), icon(c, "large"), c.get("clanLevel"),
         c.get("members"), (c.get("warLeague") or {}).get("name"), (c.get("capitalLeague") or {}).get("name"),
         c.get("warWins"), c.get("warLosses"), c.get("warTies"), c.get("warWinStreak"),
         c.get("isWarLogPublic"), c.get("clanPoints")),
    )
    cur.execute("update clan set position = %s where tag = %s", (position, c.get("tag")))
    return c


def home(items: list | None, village: str = "home") -> list[dict]:
    out = []
    for i in items or []:
        if i.get("village", "home") != village:
            continue
        row = {"name": i.get("name"), "level": i.get("level"), "max": i.get("maxLevel")}
        if i.get("equipment"):  # heróis: equipamentos em uso
            row["eq"] = [e.get("name") for e in i["equipment"] if e.get("name")]
        out.append(row)
    return out


SIEGE = {"Wall Wrecker", "Battle Blimp", "Stone Slammer", "Siege Barracks", "Log Launcher", "Flame Flinger",
         "Battle Drill", "Troop Launcher", "Sky Wagon"}
PETS = {"L.A.S.S.I", "Electro Owl", "Mighty Yak", "Unicorn", "Frosty", "Diggy", "Poison Lizard", "Phoenix",
        "Spirit Fox", "Angry Jelly", "Sneezy", "Greedy Raven"}


def _as_list(v):
    if isinstance(v, str):
        try:
            return json.loads(v)
        except ValueError:
            return []
    return v or []


def record_upgrades(cur, tag: str, old: tuple | None, new: dict) -> int:
    """Compara níveis antigos x novos e grava cada evolução. Jogador novo não gera registros (é a base)."""
    if not old:
        return 0
    o_heroes, o_troops, o_spells, o_equip, o_bheroes, o_btroops, o_th, o_bh = old
    rows = []

    def diff(old_items, new_items, cat_of):
        prev = {i.get("name"): i.get("level") or 0 for i in _as_list(old_items)}
        for i in new_items:
            before = prev.get(i["name"])
            if before is not None and (i["level"] or 0) > before:
                rows.append((tag, cat_of(i["name"]), i["name"], before, i["level"]))

    diff(o_heroes, new["heroes"], lambda n: "hero")
    diff(o_troops, new["troops"], lambda n: "siege" if n in SIEGE else "pet" if n in PETS else "troop")
    diff(o_spells, new["spells"], lambda n: "spell")
    diff(o_equip, new["equipment"], lambda n: "equipment")
    diff(o_bheroes, new["builder_heroes"], lambda n: "bh_hero")
    diff(o_btroops, new["builder_troops"], lambda n: "bh_troop")
    if o_th and new["th"] and int(new["th"]) > int(o_th):
        rows.append((tag, "cv", "Town Hall", int(o_th), new["th"]))
    if o_bh and new["bh"] and int(new["bh"]) > int(o_bh):
        rows.append((tag, "bh", "Builder Hall", int(o_bh), new["bh"]))
    if rows:
        cur.executemany("insert into player_upgrades (player_tag, category, name, from_level, to_level) values (%s,%s,%s,%s,%s)", rows)
    return len(rows)


def log_clan_stay(cur, tag: str, clan: dict, role: str | None) -> None:
    """Mantém o período do jogador em cada clã/cargo. Mais de 2 dias sem ser visto abre um novo período."""
    cur.execute("select id from player_clan_log where player_tag = %s and clan_tag = %s and coalesce(role,'') = coalesce(%s,'') "
                "and last_seen > now() - interval '48 hours' order by last_seen desc limit 1", (tag, clan["tag"], role))
    row = cur.fetchone()
    if row:
        cur.execute("update player_clan_log set last_seen = now(), clan_name = %s where id = %s", (clan.get("name"), row[0]))
    else:
        cur.execute("insert into player_clan_log (player_tag, clan_tag, clan_name, role) values (%s,%s,%s,%s)",
                    (tag, clan["tag"], clan.get("name"), role))


# ---------------------------------------------------------------------------
# Jogos do clã: dia 22 às 08:00 UTC até dia 28 às 08:00 UTC
# ---------------------------------------------------------------------------

def games_window(now: datetime | None = None) -> tuple[str, datetime, datetime]:
    now = now or datetime.now(UTC)
    start = datetime(now.year, now.month, 22, 8, tzinfo=UTC)
    end = datetime(now.year, now.month, 28, 8, tzinfo=UTC)
    return f"{now.year}-{now.month:02d}", start, end


def in_games_tracking(now: datetime | None = None) -> bool:
    """Durante os jogos (e 3 h antes / 3 h depois) a coleta de jogadores roda toda hora."""
    now = now or datetime.now(UTC)
    _, start, end = games_window(now)
    return start - timedelta(hours=3) <= now <= end + timedelta(hours=3)


def record_games(cur, p: dict, clan: dict) -> None:
    ach = next((a for a in p.get("achievements") or [] if a.get("name") == "Games Champion"), None)
    if not ach:
        return
    value = int(ach.get("value") or 0)
    now = datetime.now(UTC)
    season, start, end = games_window(now)
    if now < start - timedelta(hours=3) or now > end + timedelta(hours=3):
        return
    before = now < start
    cur.execute(
        """insert into games_points (season, player_tag, clan_tag, name, start_value, current_value, late_start, updated_at)
           values (%s,%s,%s,%s,%s,%s,%s, now())
           on conflict (season, player_tag) do update set
             clan_tag = excluded.clan_tag, name = excluded.name, updated_at = now(),
             start_value = case when %s then excluded.start_value else games_points.start_value end,
             current_value = excluded.current_value""",
        (season, p["tag"], clan["tag"], p.get("name"), value, value, not before, before),
    )


def collect_players(api: CocApi, cur, clan: dict) -> list[str]:
    members = clan.get("memberList") or []
    if not members:
        code, data = api.get(f"/clans/{enc(clan['tag'])}/members")
        members = data.get("items", []) if code == 200 else []
    today = datetime.now(UTC).date()
    tags = []
    for m in members:
        tags.append(m["tag"])  # está no clã mesmo se a API não devolver o perfil agora
        code, p = api.get(f"/players/{enc(m['tag'])}")
        if code != 200:
            continue
        heroes, troops, spells = home(p.get("heroes")), home(p.get("troops")), home(p.get("spells"))
        equip = [{"name": e.get("name"), "level": e.get("level"), "max": e.get("maxLevel")}
                 for e in p.get("heroEquipment") or [] if e.get("village", "home") == "home"]
        league = p.get("leagueTier") or p.get("league") or {}
        bh, bt = home(p.get("heroes"), "builderBase"), home(p.get("troops"), "builderBase")
        cur.execute("select heroes, troops, spells, equipment, builder_heroes, builder_troops, th_level, builder_hall "
                    "from players where tag = %s", (p["tag"],))
        old = cur.fetchone()
        record_upgrades(cur, p["tag"], old, {"heroes": heroes, "troops": troops, "spells": spells, "equipment": equip,
                                             "builder_heroes": bh, "builder_troops": bt,
                                             "th": p.get("townHallLevel"), "bh": p.get("builderHallLevel")})
        log_clan_stay(cur, p["tag"], clan, p.get("role") or m.get("role"))
        record_games(cur, p, clan)
        cur.execute(
            """insert into players (tag, name, role, th_level, th_weapon, exp_level, trophies, best_trophies, war_stars,
                 attack_wins, defense_wins, donations, donations_received, league_name, league_icon, builder_hall,
                 capital_contributions, war_preference, heroes, troops, spells, equipment,
                 clan_tag, clan_name, builder_heroes, builder_troops, builder_trophies, in_clan, left_at, updated_at)
               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, true, null, now())
               on conflict (tag) do update set name=excluded.name, role=excluded.role, th_level=excluded.th_level,
                 th_weapon=excluded.th_weapon, exp_level=excluded.exp_level, trophies=excluded.trophies,
                 best_trophies=excluded.best_trophies, war_stars=excluded.war_stars, attack_wins=excluded.attack_wins,
                 defense_wins=excluded.defense_wins, donations=excluded.donations,
                 donations_received=excluded.donations_received, league_name=excluded.league_name,
                 league_icon=excluded.league_icon, builder_hall=excluded.builder_hall,
                 capital_contributions=excluded.capital_contributions, war_preference=excluded.war_preference,
                 heroes=excluded.heroes, troops=excluded.troops, spells=excluded.spells, equipment=excluded.equipment,
                 clan_tag=excluded.clan_tag, clan_name=excluded.clan_name, builder_heroes=excluded.builder_heroes,
                 builder_troops=excluded.builder_troops, builder_trophies=excluded.builder_trophies, in_clan=true, left_at=null, updated_at=now()""",
            (p["tag"], p.get("name"), p.get("role") or m.get("role"), p.get("townHallLevel"),
             p.get("townHallWeaponLevel"), p.get("expLevel"), p.get("trophies"), p.get("bestTrophies"),
             p.get("warStars"), p.get("attackWins"), p.get("defenseWins"), p.get("donations"),
             p.get("donationsReceived"), league.get("name"), icon(league, "small"), p.get("builderHallLevel"),
             p.get("clanCapitalContributions"), p.get("warPreference"),
             json.dumps(heroes), json.dumps(troops), json.dumps(spells), json.dumps(equip),
             clan["tag"], clan.get("name"), json.dumps(bh), json.dumps(bt), p.get("builderBaseTrophies")),
        )
        cur.execute(
            """insert into player_snapshots (player_tag, snap_date, th_level, exp_level, trophies, war_stars,
                 heroes_total, troops_total, spells_total, donations)
               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
               on conflict (player_tag, snap_date) do update set th_level=excluded.th_level,
                 exp_level=excluded.exp_level, trophies=excluded.trophies, war_stars=excluded.war_stars,
                 heroes_total=excluded.heroes_total, troops_total=excluded.troops_total,
                 spells_total=excluded.spells_total, donations=excluded.donations""",
            (p["tag"], today, p.get("townHallLevel"), p.get("expLevel"), p.get("trophies"), p.get("warStars"),
             sum(h["level"] or 0 for h in heroes), sum(t["level"] or 0 for t in troops),
             sum(s["level"] or 0 for s in spells), p.get("donations")),
        )
        time.sleep(0.05)
    return tags


# ---------------------------------------------------------------------------
# Capital do clã e raides de fim de semana
# ---------------------------------------------------------------------------

def snapshot_capital(cur, clan: dict) -> str:
    cap = clan.get("clanCapital") or {}
    if not cap:
        return "capital: sem dados"
    districts = [{"id": d.get("id"), "name": d.get("name"), "level": d.get("districtHallLevel")} for d in cap.get("districts") or []]
    cur.execute(
        """insert into capital_snapshots (clan_tag, snap_date, capital_hall, points, league, districts)
           values (%s,%s,%s,%s,%s,%s)
           on conflict (clan_tag, snap_date) do update set capital_hall = excluded.capital_hall,
             points = excluded.points, league = excluded.league, districts = excluded.districts""",
        (clan["tag"], datetime.now(UTC).date(), cap.get("capitalHallLevel"), clan.get("clanCapitalPoints"),
         (clan.get("capitalLeague") or {}).get("name"), json.dumps(districts)),
    )
    return f"capital: pico {cap.get('capitalHallLevel')}"


def _slim_log(entries: list | None) -> list:
    out = []
    for e in entries or []:
        who = e.get("defender") or e.get("attacker") or {}
        out.append({
            "tag": who.get("tag"), "name": who.get("name"), "level": who.get("level"), "badge": icon(who, "small"),
            "attacks": e.get("attackCount"), "districts": e.get("districtCount"), "destroyed": e.get("districtsDestroyed"),
            "detail": [{"name": d.get("name"), "hall": d.get("districtHallLevel"), "pct": d.get("destructionPercent"),
                        "stars": d.get("stars"), "attacks": d.get("attackCount"), "loot": d.get("totalLooted")}
                       for d in e.get("districts") or []],
        })
    return out


def collect_raids(api: CocApi, cur, clan_tag: str) -> str:
    cur.execute("select count(*) from raid_seasons where clan_tag = %s", (clan_tag,))
    first = (cur.fetchone() or [0])[0] in (0, "0")
    code, data = api.get(f"/clans/{enc(clan_tag)}/capitalraidseasons?limit={10 if first else 2}")
    if code != 200:
        return f"raides: erro {code}"
    n = 0
    for r in data.get("items", []):
        start = parse_time(r.get("startTime"))
        if not start:
            continue
        cur.execute(
            """insert into raid_seasons (clan_tag, start_time, end_time, state, capital_total_loot, raids_completed,
                 total_attacks, districts_destroyed, offensive_reward, defensive_reward, attack_log, defense_log, updated_at)
               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now())
               on conflict (clan_tag, start_time) do update set end_time = excluded.end_time, state = excluded.state,
                 capital_total_loot = excluded.capital_total_loot, raids_completed = excluded.raids_completed,
                 total_attacks = excluded.total_attacks, districts_destroyed = excluded.districts_destroyed,
                 offensive_reward = excluded.offensive_reward, defensive_reward = excluded.defensive_reward,
                 attack_log = excluded.attack_log, defense_log = excluded.defense_log, updated_at = now()""",
            (clan_tag, start, parse_time(r.get("endTime")), r.get("state"), r.get("capitalTotalLoot"), r.get("raidsCompleted"),
             r.get("totalAttacks"), r.get("enemyDistrictsDestroyed"), r.get("offensiveReward"), r.get("defensiveReward"),
             json.dumps(_slim_log(r.get("attackLog"))), json.dumps(_slim_log(r.get("defenseLog")))),
        )
        for m in r.get("members") or []:
            cur.execute(
                """insert into raid_members (clan_tag, start_time, player_tag, name, attacks, attack_limit, bonus_limit, looted)
                   values (%s,%s,%s,%s,%s,%s,%s,%s)
                   on conflict (clan_tag, start_time, player_tag) do update set name = excluded.name,
                     attacks = excluded.attacks, attack_limit = excluded.attack_limit,
                     bonus_limit = excluded.bonus_limit, looted = excluded.looted""",
                (clan_tag, start, m.get("tag"), m.get("name"), m.get("attacks") or 0, m.get("attackLimit") or 5,
                 m.get("bonusAttackLimit") or 0, m.get("capitalResourcesLooted") or 0),
            )
        n += 1
    return f"raides: {n} temporada(s)"


def needs_full(cur) -> bool:
    if os.getenv("FORCE_FULL") == "1" or in_games_tracking():
        return True
    hours = float(os.getenv("FULL_EVERY_HOURS", "20"))
    cur.execute("select max(finished_at) from collector_runs where ok and mode = 'full'")
    last = cur.fetchone()[0]
    return last is None or datetime.now(UTC) - last > timedelta(hours=hours)


# ---------------------------------------------------------------------------

def clan_tags() -> list[str]:
    raw = os.getenv("CLAN_TAGS") or ",".join(filter(None, [os.getenv("CLAN_TAG"), os.getenv("CLAN_TAG_2")]))
    tags = [t for t in (norm_tag(x) for x in raw.replace(";", ",").replace("\n", ",").split(",")) if t]
    log(f"Clãs configurados: {', '.join(tags) or '(nenhum)'}")
    if not tags:
        sys.exit("Defina CLAN_TAGS (ex: #AAA,#BBB).")
    return list(dict.fromkeys(tags))


def main() -> None:
    tags = clan_tags()
    base = PROXY_BASE if PROXY_MODE else (os.getenv("COC_API_BASE") or "https://api.clashofclans.com/v1")
    api = CocApi(get_api_token(), base)
    print(f"::notice title=API::{base}", flush=True)
    conn = connect()
    with conn:
        with conn.cursor() as cur:
            full = needs_full(cur)
            mode = "full" if full else "war"
            cur.execute("insert into collector_runs (mode) values (%s) returning id", (mode,))
            run_id = cur.fetchone()[0]
        conn.commit()

        msgs, all_members, players_ok = [], [], True
        try:
            with conn.cursor() as cur:
                try:
                    msgs.append(collect_lookups(api, cur))
                    conn.commit()
                except Exception as e:
                    conn.rollback()
                    msgs.append(f"buscas: falhou ({e})")
                failed = []
                for pos, clan_tag in enumerate(tags):
                    try:
                        clan = collect_clan(api, cur, clan_tag, pos)
                    except (LookupError, RuntimeError) as e:
                        conn.rollback()
                        failed.append(str(e))
                        msgs.append(f"FALHOU: {e}")
                        players_ok = False
                        continue
                    msgs.append(f"[{clan.get('name')}]")
                    try:
                        msgs.append(snapshot_capital(cur, clan))
                        conn.commit()
                    except Exception as e:
                        conn.rollback()
                        msgs.append(f"capital: falhou ({e})")
                    conn.commit()
                    for step in (collect_raids, collect_current_war, collect_cwl, reconcile_warlog):
                        try:
                            msgs.append(step(api, cur, clan_tag))
                        except Exception as e:  # um passo falhar não derruba os outros
                            conn.rollback()
                            msgs.append(f"{step.__name__}: falhou ({e})")
                        else:
                            conn.commit()
                    if full:
                        got = collect_players(api, cur, clan)
                        players_ok = players_ok and bool(got)
                        all_members += got
                        msgs.append(f"{len(got)} jogadores")
                        conn.commit()
                try:
                    msgs.append(collect_forca(api, cur))
                    conn.commit()
                except Exception as e:
                    conn.rollback()
                    msgs.append(f"força: falhou ({e})")
                # quem não está em nenhum dos clãs acompanhados vira "fora do clã"
                if full and players_ok and all_members:
                    cur.execute("update players set in_clan = false, left_at = coalesce(left_at, now()) "
                                "where in_clan and not (tag = any(%s))", (all_members,))
                if api.falhas or api.puladas:
                    msgs.append(f"API lenta: {api.falhas} chamada(s) sem resposta, {api.puladas} adiada(s)")
                    print(f"::warning title=API lenta::{api.falhas} chamada(s) sem resposta, {api.puladas} adiada(s) para a próxima coleta", flush=True)
                cur.execute("update collector_runs set finished_at = now(), ok = %s, message = %s where id = %s",
                            (not failed, " · ".join(msgs), run_id))
            conn.commit()
            for f in failed:
                print(f"::error title=Coletor::{f}", flush=True)
            if failed and len(failed) == len(tags):
                sys.exit(1)
        except BaseException as e:
            conn.rollback()
            with conn.cursor() as cur:
                cur.execute("update collector_runs set finished_at = now(), ok = false, message = %s where id = %s",
                            (f"{e}", run_id))
            conn.commit()
            raise
    for m in msgs:
        log(m)


if __name__ == "__main__":
    try:
        main()
    except SystemExit as e:
        if e.code not in (None, 0):
            # aparece como aviso na página da execução no GitHub
            print(f"::error title=Coletor::{e.code}", flush=True)
        raise
    except Exception as e:
        print(f"::error title=Coletor::{type(e).__name__}: {e}", flush=True)
        raise

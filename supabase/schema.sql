-- =====================================================================
-- QG do Clã — esquema do banco (Supabase / Postgres)
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em Run.
-- Pode rodar de novo sem problema (é idempotente).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Acesso: quem do core pode entrar no app
-- ---------------------------------------------------------------------
create table if not exists members_access (
  email       text primary key,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table members_access add column if not exists player_tag text;   -- jogador vinculado (opcional)
alter table members_access add column if not exists nome text;         -- apelido para identificar

create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and is_admin
  );
$$;

-- ---------------------------------------------------------------------
-- Clã
-- ---------------------------------------------------------------------
create table if not exists clan (
  tag                 text primary key,
  name                text,
  description         text,
  badge_url           text,
  clan_level          int,
  members             int,
  war_league          text,
  capital_league      text,
  war_wins            int,
  war_losses          int,
  war_ties            int,
  war_win_streak      int,
  is_war_log_public   boolean,
  clan_points         int,
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Jogadores (estado atual) + fotos diárias para evolução
-- ---------------------------------------------------------------------
create table if not exists players (
  tag                   text primary key,
  name                  text,
  role                  text,
  th_level              int,
  th_weapon             int,
  exp_level             int,
  trophies              int,
  best_trophies         int,
  war_stars             int,
  attack_wins           int,
  defense_wins          int,
  donations             int,
  donations_received    int,
  league_name           text,
  league_icon           text,
  builder_hall          int,
  capital_contributions bigint,
  war_preference        text,
  heroes                jsonb not null default '[]',
  troops                jsonb not null default '[]',
  spells                jsonb not null default '[]',
  equipment             jsonb not null default '[]',
  in_clan               boolean not null default true,
  first_seen            timestamptz not null default now(),
  left_at               timestamptz,
  updated_at            timestamptz not null default now()
);

-- colunas adicionadas depois (rodar o arquivo de novo atualiza bancos já criados)
alter table players add column if not exists clan_tag       text;
alter table players add column if not exists clan_name      text;
alter table players add column if not exists builder_heroes jsonb not null default '[]';
alter table players add column if not exists builder_troops jsonb not null default '[]';
alter table players add column if not exists builder_trophies int;
create index if not exists players_clan_idx on players (clan_tag);
alter table clan    add column if not exists position int;   -- 0 = principal, 1 = secundário

create table if not exists player_snapshots (
  player_tag      text not null references players(tag) on delete cascade,
  snap_date       date not null,
  th_level        int,
  exp_level       int,
  trophies        int,
  war_stars       int,
  heroes_total    int,
  troops_total    int,
  spells_total    int,
  donations       int,
  primary key (player_tag, snap_date)
);

-- ---------------------------------------------------------------------
-- Guerras (normal, amistosa, CWL)
-- ---------------------------------------------------------------------
create table if not exists wars (
  id                    text primary key,
  war_type              text not null check (war_type in ('normal','friendly','cwl')),
  type_confirmed        boolean not null default false,
  state                 text,
  team_size             int,
  attacks_per_member    int,
  preparation_start     timestamptz,
  start_time            timestamptz,
  end_time              timestamptz,
  clan_tag              text,
  clan_name             text,
  clan_stars            int,
  clan_destruction      numeric(6,2),
  clan_attacks          int,
  opponent_tag          text,
  opponent_name         text,
  opponent_badge        text,
  opponent_stars        int,
  opponent_destruction  numeric(6,2),
  opponent_attacks      int,
  result                text,
  cwl_season            text,
  cwl_round             int,
  battle_modifier       text,
  updated_at            timestamptz not null default now()
);
create index if not exists wars_start_idx on wars (start_time desc);

create table if not exists war_members (
  war_id        text not null references wars(id) on delete cascade,
  player_tag    text not null,
  side          text not null check (side in ('clan','opponent')),
  name          text,
  th_level      int,
  map_position  int,
  attacks_used  int not null default 0,
  primary key (war_id, player_tag)
);

create table if not exists war_attacks (
  war_id         text not null references wars(id) on delete cascade,
  attack_order   int  not null,
  side           text not null check (side in ('clan','opponent')),
  attacker_tag   text not null,
  defender_tag   text not null,
  attacker_th    int,
  defender_th    int,
  attacker_pos   int,
  defender_pos   int,
  stars          int,
  destruction    numeric(6,2),
  duration       int,               -- segundos
  primary key (war_id, attack_order, attacker_tag)
);
create index if not exists war_attacks_attacker_idx on war_attacks (attacker_tag);

-- ---------------------------------------------------------------------
-- Relatórios publicados (foto dos dados num momento)
-- ---------------------------------------------------------------------
create table if not exists reports (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null,
  title            text not null,
  subtitle         text,
  params           jsonb not null default '{}',
  data             jsonb not null default '{}',
  created_by_email text,
  created_at       timestamptz not null default now(),
  revoked          boolean not null default false
);

-- ---------------------------------------------------------------------
-- Registro das execuções do coletor ("última atualização")
-- ---------------------------------------------------------------------
create table if not exists collector_runs (
  id           bigserial primary key,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  ok           boolean,
  mode         text,
  message      text
);

-- ---------------------------------------------------------------------
-- Evoluções detectadas (heróis, tropas, feitiços, equipamentos, CV...)
-- O coletor compara os níveis do dia com os do dia anterior.
-- ---------------------------------------------------------------------
create table if not exists player_upgrades (
  id           bigserial primary key,
  player_tag   text not null,
  detected_at  timestamptz not null default now(),
  category     text not null,      -- hero, troop, spell, equipment, pet, siege, cv, bh_hero, bh_troop, bh
  name         text not null,
  from_level   int,
  to_level     int
);
create index if not exists player_upgrades_player_idx on player_upgrades (player_tag, detected_at desc);

-- ---------------------------------------------------------------------
-- Passagens do jogador pelos clãs acompanhados (cargo e período)
-- ---------------------------------------------------------------------
create table if not exists player_clan_log (
  id          bigserial primary key,
  player_tag  text not null,
  clan_tag    text not null,
  clan_name   text,
  role        text,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);
create index if not exists player_clan_log_player_idx on player_clan_log (player_tag, last_seen desc);

-- ---------------------------------------------------------------------
-- Minha vila: exportação de dados colada pelo próprio jogador
-- (construções, muros, melhorias em andamento com o tempo restante)
-- ---------------------------------------------------------------------
create table if not exists village_exports (
  player_tag   text primary key,
  data         jsonb not null,
  exported_at  timestamptz not null,          -- quando o jogador copiou no jogo
  saved_at     timestamptz not null default now(),
  saved_by     text
);

-- ---------------------------------------------------------------------
-- Raides de fim de semana (capital do clã)
-- ---------------------------------------------------------------------
create table if not exists raid_seasons (
  clan_tag            text not null,
  start_time          timestamptz not null,
  end_time            timestamptz,
  state               text,
  capital_total_loot  int,
  raids_completed     int,
  total_attacks       int,
  districts_destroyed int,
  offensive_reward    int,
  defensive_reward    int,
  attack_log          jsonb not null default '[]',
  defense_log         jsonb not null default '[]',
  updated_at          timestamptz not null default now(),
  primary key (clan_tag, start_time)
);
create table if not exists raid_members (
  clan_tag      text not null,
  start_time    timestamptz not null,
  player_tag    text not null,
  name          text,
  attacks       int not null default 0,
  attack_limit  int not null default 5,
  bonus_limit   int not null default 0,
  looted        int not null default 0,
  primary key (clan_tag, start_time, player_tag)
);

-- Capital do clã: uma foto por dia (nível do pico, distritos, pontos, liga)
create table if not exists capital_snapshots (
  clan_tag      text not null,
  snap_date     date not null,
  capital_hall  int,
  points        int,
  league        text,
  districts     jsonb not null default '[]',
  primary key (clan_tag, snap_date)
);

-- Jogos do clã: pontos de cada jogador por edição (pela conquista "Campeão dos Jogos")
create table if not exists games_points (
  season        text not null,              -- AAAA-MM
  player_tag    text not null,
  clan_tag      text,
  name          text,
  start_value   bigint not null,
  current_value bigint not null,
  late_start    boolean not null default false,   -- base pega depois do início (pontos podem estar menores)
  updated_at    timestamptz not null default now(),
  primary key (season, player_tag)
);

-- Avisos publicados pelos admins: eventos do jogo, promoções e itens grátis da loja
create table if not exists avisos (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null default 'evento' check (tipo in ('evento','loja','gratis','aviso')),
  titulo           text not null,
  descricao        text,
  link             text,
  starts_at        timestamptz,
  ends_at          timestamptz,
  created_by_email text,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Bônus da liga (CWL): quem recebeu, quanto, e quem está na fila
-- ---------------------------------------------------------------------
create table if not exists cwl_bonus (
  id               uuid primary key default gen_random_uuid(),
  season           text not null,                 -- temporada da liga, 'AAAA-MM'
  clan_tag         text,
  player_tag       text not null,
  player_name      text,
  medals           int  not null default 0,       -- medalhas de bônus enviadas
  status           text not null default 'enviado' check (status in ('enviado','planejado')),
  note             text,
  created_by_email text,
  created_at       timestamptz not null default now()
);
create index if not exists cwl_bonus_season_idx on cwl_bonus (season desc);
create index if not exists cwl_bonus_player_idx on cwl_bonus (player_tag);

-- =====================================================================
-- Segurança (RLS): só quem está em members_access lê os dados.
-- O coletor grava pela conexão direta do Postgres, que ignora RLS.
-- =====================================================================
alter table members_access   enable row level security;
alter table clan             enable row level security;
alter table players          enable row level security;
alter table player_snapshots enable row level security;
alter table wars             enable row level security;
alter table war_members      enable row level security;
alter table war_attacks      enable row level security;
alter table reports          enable row level security;
alter table collector_runs   enable row level security;
alter table cwl_bonus        enable row level security;
alter table player_upgrades  enable row level security;
alter table player_clan_log  enable row level security;
alter table village_exports  enable row level security;
alter table raid_seasons      enable row level security;
alter table raid_members      enable row level security;
alter table capital_snapshots enable row level security;
alter table games_points      enable row level security;
alter table avisos            enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clan','players','player_snapshots','wars','war_members','war_attacks','collector_runs','player_upgrades','player_clan_log','raid_seasons','raid_members','capital_snapshots','games_points','avisos']
  loop
    execute format('drop policy if exists "core le" on %I', t);
    execute format('create policy "core le" on %I for select to authenticated using (is_member())', t);
  end loop;
end $$;

drop policy if exists "ve proprio ou admin" on members_access;
create policy "ve proprio ou admin" on members_access for select to authenticated
  using (is_admin() or lower(email) = lower(auth.jwt() ->> 'email'));
drop policy if exists "admin adiciona" on members_access;
create policy "admin adiciona" on members_access for insert to authenticated with check (is_admin());
drop policy if exists "admin altera" on members_access;
create policy "admin altera" on members_access for update to authenticated using (is_admin());
drop policy if exists "admin remove" on members_access;
create policy "admin remove" on members_access for delete to authenticated using (is_admin());

drop policy if exists "core le bonus" on cwl_bonus;
create policy "core le bonus" on cwl_bonus for select to authenticated using (is_admin());
drop policy if exists "core lanca bonus" on cwl_bonus;
create policy "core lanca bonus" on cwl_bonus for insert to authenticated with check (is_admin());
drop policy if exists "core edita bonus" on cwl_bonus;
create policy "core edita bonus" on cwl_bonus for update to authenticated using (is_admin());
drop policy if exists "core apaga bonus" on cwl_bonus;
create policy "core apaga bonus" on cwl_bonus for delete to authenticated using (is_admin());

drop policy if exists "core le relatorios" on reports;
create policy "core le relatorios" on reports for select to authenticated using (is_admin());
drop policy if exists "core cria relatorios" on reports;
create policy "core cria relatorios" on reports for insert to authenticated with check (is_admin());
drop policy if exists "core revoga relatorios" on reports;
create policy "core revoga relatorios" on reports for update to authenticated using (is_admin());

-- Uma vila só pode estar ligada a uma conta
create unique index if not exists members_access_player_idx on members_access (player_tag) where player_tag is not null;

-- Quem pode ver a "Minha vila" de uma tag: o dono, quem é Líder/Colíder no jogo e os admins do app
create or replace function can_view_village(p_tag text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access ma
    left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (ma.player_tag = p_tag or ma.is_admin or pl.role in ('leader', 'coLeader'))
  );
$$;
create or replace function my_player_tag() returns text
language sql stable security definer set search_path = public as $$
  select player_tag from members_access where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
grant execute on function can_view_village(text) to authenticated;
grant execute on function my_player_tag() to authenticated;

drop policy if exists "ve vila" on village_exports;
create policy "ve vila" on village_exports for select to authenticated using (can_view_village(player_tag));
drop policy if exists "dono grava vila" on village_exports;
create policy "dono grava vila" on village_exports for insert to authenticated with check (player_tag = my_player_tag());
drop policy if exists "dono atualiza vila" on village_exports;
create policy "dono atualiza vila" on village_exports for update to authenticated using (player_tag = my_player_tag()) with check (player_tag = my_player_tag());

drop policy if exists "admin cria aviso" on avisos;
create policy "admin cria aviso" on avisos for insert to authenticated with check (is_admin());
drop policy if exists "admin edita aviso" on avisos;
create policy "admin edita aviso" on avisos for update to authenticated using (is_admin());
drop policy if exists "admin apaga aviso" on avisos;
create policy "admin apaga aviso" on avisos for delete to authenticated using (is_admin());

-- Leitura pública de UM relatório pelo link (sem listar os outros)
create or replace function get_public_report(p_slug text)
returns table (slug text, title text, subtitle text, params jsonb, data jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.slug, r.title, r.subtitle, r.params, r.data, r.created_at
  from reports r
  where r.slug = p_slug and not r.revoked;
$$;
grant execute on function get_public_report(text) to anon, authenticated;

-- =====================================================================
-- Contas com usuário e senha (cadastradas pelos admins no painel Gestão)
-- O usuário vira um e-mail interno "<usuario>@qg-do-cla.app" (nunca recebe e-mail).
-- =====================================================================
alter table members_access add column if not exists username text;
create unique index if not exists members_access_username_idx on members_access (lower(username)) where username is not null;

create or replace function admin_create_user(p_username text, p_password text, p_is_admin boolean default false,
                                             p_nome text default null, p_player_tag text default null)
returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_user  text := lower(trim(p_username));
  v_email text;
  v_id    uuid := gen_random_uuid();
begin
  if not is_admin() then raise exception 'Só admins podem cadastrar usuários'; end if;
  if v_user !~ '^[a-z0-9._-]{3,24}$' then
    raise exception 'Usuário inválido: use de 3 a 24 letras minúsculas, números, ponto, traço ou _';
  end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  v_email := v_user || '@qg-do-cla.app';
  if exists (select 1 from auth.users where lower(email) = v_email) then raise exception 'Esse usuário já existe'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('username', v_user, 'nome', p_nome),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());

  insert into members_access (email, is_admin, username, nome, player_tag)
  values (v_email, coalesce(p_is_admin, false), v_user, nullif(trim(p_nome), ''), nullif(trim(p_player_tag), ''))
  on conflict (email) do update set is_admin = excluded.is_admin, username = excluded.username,
    nome = excluded.nome, player_tag = excluded.player_tag;
  return v_user;
end $$;

create or replace function admin_set_password(p_email text, p_password text)
returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not is_admin() then raise exception 'Só admins podem trocar a senha de outros'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
  where lower(email) = lower(p_email);
  if not found then raise exception 'Usuário não encontrado'; end if;
end $$;

create or replace function admin_delete_user(p_email text)
returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Só admins podem remover usuários'; end if;
  if lower(p_email) = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'Você não pode remover a própria conta'; end if;
  delete from members_access where lower(email) = lower(p_email);
  delete from auth.users where lower(email) = lower(p_email) and email like '%@qg-do-cla.app';
end $$;

revoke all on function admin_create_user(text, text, boolean, text, text) from public, anon;
revoke all on function admin_set_password(text, text) from public, anon;
revoke all on function admin_delete_user(text) from public, anon;
grant execute on function admin_create_user(text, text, boolean, text, text) to authenticated;
grant execute on function admin_set_password(text, text) to authenticated;
grant execute on function admin_delete_user(text) to authenticated;

-- =====================================================================
-- Estatísticas de guerra por jogador
--   p_types: array com 'normal', 'friendly', 'cwl'
--   p_clan : tag do clã, ou null para todos
--   Período considerado pela data de início da batalha.
-- =====================================================================
drop function if exists war_player_stats(timestamptz, timestamptz, text[]);
drop function if exists war_player_stats(timestamptz, timestamptz, text[], text);
create or replace function war_player_stats(
  p_from  timestamptz default now() - interval '30 days',
  p_to    timestamptz default now(),
  p_types text[]      default array['normal','friendly','cwl'],
  p_clan  text        default null           -- null = todos os clãs
)
returns table (
  player_tag          text,
  name                text,
  th_level            int,
  in_clan             boolean,
  clan_name           text,
  wars                int,
  attacks_available   int,
  attacks_used        int,
  missed              int,
  stars               int,
  avg_stars           numeric,
  avg_destruction     numeric,
  avg_duration        numeric,
  triples             int,
  triple_rate         numeric,
  zero_stars          int,
  attacks_up          int,
  attacks_same        int,
  attacks_down        int,
  avg_stars_same_th   numeric,
  defenses            int,
  avg_stars_conceded  numeric
)
language sql stable security invoker set search_path = public as $$
  with w as (
    select * from wars
    where war_type = any(p_types)
      and (p_clan is null or clan_tag = p_clan)
      and start_time >= p_from and start_time < p_to
      and state in ('inWar','warEnded')
  ),
  part as (                             -- participação do nosso lado
    select wm.player_tag,
           count(*)                                                    as wars,
           sum(w.attacks_per_member)                                      as available,
           sum(case when w.state = 'warEnded'
                    then greatest(w.attacks_per_member - wm.attacks_used, 0) else 0 end) as missed
    from war_members wm join w on w.id = wm.war_id
    where wm.side = 'clan'
    group by wm.player_tag
  ),
  atk as (
    select a.attacker_tag as player_tag,
           count(*)                                           as used,
           sum(a.stars)                                       as stars,
           avg(a.stars)                                       as avg_stars,
           avg(a.destruction)                                 as avg_destr,
           avg(nullif(a.duration, 0))                         as avg_dur,
           count(*) filter (where a.stars = 3)                as triples,
           count(*) filter (where a.stars = 0)                as zeros,
           count(*) filter (where a.defender_th > a.attacker_th) as up,
           count(*) filter (where a.defender_th = a.attacker_th) as same,
           count(*) filter (where a.defender_th < a.attacker_th) as down,
           avg(a.stars) filter (where a.defender_th = a.attacker_th) as avg_same
    from war_attacks a join w on w.id = a.war_id
    where a.side = 'clan'
    group by a.attacker_tag
  ),
  def as (
    select a.defender_tag as player_tag,
           count(*) as defenses,
           avg(a.stars) as conceded
    from war_attacks a join w on w.id = a.war_id
    where a.side = 'opponent'
    group by a.defender_tag
  )
  select p.player_tag,
         coalesce(pl.name, wm_last.name),
         coalesce(pl.th_level, wm_last.th_level),
         coalesce(pl.in_clan, false),
         pl.clan_name,
         p.wars::int,
         p.available::int,
         coalesce(atk.used, 0)::int,
         p.missed::int,
         coalesce(atk.stars, 0)::int,
         round(atk.avg_stars, 2),
         round(atk.avg_destr, 1),
         round(atk.avg_dur, 0),
         coalesce(atk.triples, 0)::int,
         round(case when atk.used > 0 then atk.triples::numeric / atk.used * 100 end, 1),
         coalesce(atk.zeros, 0)::int,
         coalesce(atk.up, 0)::int,
         coalesce(atk.same, 0)::int,
         coalesce(atk.down, 0)::int,
         round(atk.avg_same, 2),
         coalesce(def.defenses, 0)::int,
         round(def.conceded, 2)
  from part p
  left join atk on atk.player_tag = p.player_tag
  left join def on def.player_tag = p.player_tag
  left join players pl on pl.tag = p.player_tag
  left join lateral (
    select wm.name, wm.th_level from war_members wm
    join w on w.id = wm.war_id
    where wm.player_tag = p.player_tag
    order by w.start_time desc limit 1
  ) wm_last on true
  order by atk.avg_stars desc nulls last, atk.avg_destr desc nulls last;
$$;

grant execute on function war_player_stats(timestamptz, timestamptz, text[], text) to authenticated;
grant execute on function is_member() to authenticated;
grant execute on function is_admin()  to authenticated;

-- =====================================================================
-- PRIMEIRO ADMIN — troque pelo seu e-mail e rode esta linha.
-- =====================================================================
-- insert into members_access (email, is_admin) values ('seu-email@gmail.com', true)
--   on conflict (email) do update set is_admin = true;

-- =====================================================================
-- Disparo do coletor pelo próprio banco (o agendamento do GitHub atrasa
-- e pula execuções). O pg_cron confere a cada 5 min e chama o GitHub:
--   raides de fim de semana e jogos do clã: a cada 20 min
--   resto do tempo: de hora em hora
-- Precisa do token do GitHub guardado no Vault com o nome 'github_token'.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists coletor_disparos (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  origem  text,
  req_id  bigint
);
alter table coletor_disparos enable row level security;

create or replace function public.qg_evento_ativo(p_now timestamptz default now()) returns text
language sql stable security definer set search_path = public as $$
  select case
    -- jogos do clã: dia 22 08:00 UTC até dia 28 08:00 UTC (+3 h de folga)
    when p_now >= make_timestamptz(extract(year from p_now at time zone 'UTC')::int, extract(month from p_now at time zone 'UTC')::int, 22, 5, 0, 0, 'UTC')
     and p_now <= make_timestamptz(extract(year from p_now at time zone 'UTC')::int, extract(month from p_now at time zone 'UTC')::int, 28, 11, 0, 0, 'UTC') then 'jogos'
    -- raides: sexta 07:00 UTC até segunda 07:00 UTC
    when extract(isodow from p_now at time zone 'UTC') in (6, 7)
      or (extract(isodow from p_now at time zone 'UTC') = 5 and extract(hour from p_now at time zone 'UTC') >= 7)
      or (extract(isodow from p_now at time zone 'UTC') = 1 and extract(hour from p_now at time zone 'UTC') < 8) then 'raides'
    -- guerra: da 1 h antes de começar até o fim (lembretes e ataques restantes em dia)
    when exists (select 1 from wars w where w.state in ('preparation', 'inWar')
                   and ((w.state = 'preparation' and w.start_time <= p_now + interval '1 hour')
                     or (w.state = 'inWar' and w.end_time <= p_now + interval '4 hours'))) then 'guerra'
    else null end
$$;

create or replace function public.qg_disparar_coletor(p_origem text default 'agenda') returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare tok text; rid bigint;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_token' limit 1;
  if tok is null then raise exception 'Falta o token do GitHub no Vault (github_token)'; end if;
  select net.http_post(
    url := 'https://api.github.com/repos/juniorfc10/qg-do-cla/actions/workflows/coletor.yml/dispatches',
    headers := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                                  'User-Agent', 'qg-do-cla', 'X-GitHub-Api-Version', '2022-11-28'),
    body := jsonb_build_object('ref', 'main')) into rid;
  insert into coletor_disparos (origem, req_id) values (p_origem, rid);
  return rid;
end $$;
revoke all on function public.qg_disparar_coletor(text) from public, anon, authenticated;

create or replace function public.qg_coletor_tick() returns text
language plpgsql security definer set search_path = public, vault as $$
declare ev text := qg_evento_ativo(); passo interval; ultimo timestamptz;
begin
  if not exists (select 1 from vault.secrets where name = 'github_token') then return 'sem token'; end if;
  passo := case when ev is null then interval '60 minutes' else interval '20 minutes' end;
  -- conta também as coletas que vieram do agendamento reserva do GitHub
  select greatest((select max(at) from coletor_disparos), (select max(started_at) from collector_runs)) into ultimo;
  if ultimo is not null and ultimo > now() - passo + interval '2 minutes' then return 'cedo'; end if;
  perform qg_disparar_coletor(coalesce(ev, 'agenda'));
  return 'disparado ' || coalesce(ev, 'normal');
end $$;
revoke all on function public.qg_coletor_tick() from public, anon, authenticated;

-- Botão "Atualizar agora" do app: qualquer membro, no máximo uma vez a cada 5 min para o clã todo
create or replace function public.qg_atualizar_agora() returns jsonb
language plpgsql security definer set search_path = public as $$
declare ultimo timestamptz;
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  select max(at) into ultimo from coletor_disparos;
  if ultimo > now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'espera_seg', ceil(extract(epoch from (ultimo + interval '5 minutes' - now()))));
  end if;
  perform qg_disparar_coletor('botao');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.qg_atualizar_agora() from public, anon;
grant execute on function public.qg_atualizar_agora() to authenticated;

select cron.schedule('qg-coletor', '*/5 * * * *', $$select public.qg_coletor_tick()$$);

-- =====================================================================
-- Entrada por link / código (sem criar conta, sem e-mail pessoal)
-- O admin gera um link por pessoa: https://.../#/e/CODIGO. O mesmo código
-- pode ser digitado no app. A função "entrar" troca o código por uma sessão.
-- =====================================================================
create table if not exists acesso_links (
  code          text primary key,
  email         text not null references members_access(email) on delete cascade on update cascade,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  uses          int not null default 0,
  revoked       boolean not null default false
);
create index if not exists acesso_links_email_idx on acesso_links (email);
alter table acesso_links enable row level security;
drop policy if exists "admin ve links" on acesso_links;
create policy "admin ve links" on acesso_links for select to authenticated using (is_admin());

-- 10 caracteres sem letras/números que confundem (sem O/0, I/1, L)
create or replace function gen_access_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(10); c text := ''; i int;
begin
  for i in 0..9 loop c := c || substr(a, 1 + (get_byte(b, i) % 31), 1); end loop;
  return c;
end $$;

-- Novo código para uma conta (desativa os anteriores dela)
create or replace function _novo_codigo(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update acesso_links set revoked = true where lower(email) = lower(p_email) and not revoked;
  loop
    v := gen_access_code();
    exit when not exists (select 1 from acesso_links where code = v);
  end loop;
  insert into acesso_links (code, email) values (v, (select email from members_access where lower(email) = lower(p_email)));
  return v;
end $$;
revoke all on function _novo_codigo(text) from public, anon, authenticated;

-- Admin cria o acesso de uma pessoa: conta interna + link
create or replace function admin_create_link(p_nome text, p_is_admin boolean default false, p_player_tag text default null)
returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare v_id uuid := gen_random_uuid(); v_email text;
begin
  if not is_admin() then raise exception 'Só admins podem criar acessos'; end if;
  if nullif(trim(p_player_tag), '') is not null then
    if exists (select 1 from members_access where player_tag = trim(p_player_tag)) then
      raise exception 'Essa vila já tem acesso. Use "Novo link" na lista de usuários.';
    end if;
    select name into p_nome from players where tag = trim(p_player_tag);
  end if;
  p_nome := coalesce(nullif(trim(p_nome), ''), 'Convidado');
  v_email := 'm-' || lower(substr(replace(v_id::text, '-', ''), 1, 12)) || '@qg-do-cla.app';
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          crypt(encode(gen_random_bytes(24), 'hex'), gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nome', trim(p_nome), 'via', 'link'),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  insert into members_access (email, is_admin, nome, player_tag)
  values (v_email, coalesce(p_is_admin, false), trim(p_nome), nullif(trim(p_player_tag), ''));
  return _novo_codigo(v_email);
end $$;

-- Admin gera um link novo para quem já tem acesso (o antigo para de funcionar)
create or replace function admin_new_link(p_email text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só admins podem gerar links'; end if;
  if not exists (select 1 from members_access where lower(email) = lower(p_email)) then raise exception 'Conta não encontrada'; end if;
  return _novo_codigo(p_email);
end $$;

create or replace function admin_revoke_links(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só admins podem desativar links'; end if;
  update acesso_links set revoked = true where lower(email) = lower(p_email) and not revoked;
end $$;

-- A própria pessoa vê o código dela (para entrar em outro aparelho) e pode trocar
create or replace function my_access_code(p_novo boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v text;
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  if not p_novo then
    select code into v from acesso_links where lower(email) = v_email and not revoked order by created_at desc limit 1;
    if v is not null then return v; end if;
  end if;
  return _novo_codigo(v_email);
end $$;

-- Quem entrou por link sem vila escolhe quem é (vilas do clã que ainda não têm dono)
create or replace function unclaimed_players()
returns table (tag text, name text, th_level int, clan_name text, role text)
language sql stable security definer set search_path = public as $$
  select p.tag, p.name, p.th_level, p.clan_name, p.role from players p
  where is_member() and p.in_clan and not exists (select 1 from members_access m where m.player_tag = p.tag)
  order by p.clan_name, p.name;
$$;

create or replace function claim_my_village(p_tag text) returns text
language plpgsql security definer set search_path = public as $$
declare v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v_nome text;
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  if exists (select 1 from members_access where lower(email) = v_email and player_tag is not null) then
    raise exception 'Sua conta já está ligada a uma vila. Peça a um admin para trocar.';
  end if;
  select name into v_nome from players where tag = p_tag and in_clan;
  if v_nome is null then raise exception 'Essa vila não está nos clãs do QG'; end if;
  if exists (select 1 from members_access where player_tag = p_tag) then raise exception 'Essa vila já foi escolhida por outra pessoa'; end if;
  update members_access set player_tag = p_tag, nome = v_nome where lower(email) = v_email;
  return v_nome;
end $$;
revoke all on function unclaimed_players() from public, anon;
revoke all on function claim_my_village(text) from public, anon;
grant execute on function unclaimed_players() to authenticated;
grant execute on function claim_my_village(text) to authenticated;

-- Usado só pela função "entrar" (service role)
create or replace function use_access_code(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  update acesso_links l set last_used_at = now(), uses = uses + 1
   where code = upper(p_code) and not revoked
     and exists (select 1 from members_access m where m.email = l.email)
  returning email into v_email;
  return v_email;
end $$;
revoke all on function use_access_code(text) from public, anon, authenticated;
grant execute on function use_access_code(text) to service_role;

revoke all on function admin_create_link(text, boolean, text) from public, anon;
revoke all on function admin_new_link(text) from public, anon;
revoke all on function admin_revoke_links(text) from public, anon;
revoke all on function my_access_code(boolean) from public, anon;
grant execute on function admin_create_link(text, boolean, text) to authenticated;
grant execute on function admin_new_link(text) to authenticated;
grant execute on function admin_revoke_links(text) to authenticated;
grant execute on function my_access_code(boolean) to authenticated;

-- Remover usuário: também apaga as contas criadas por link (m-...@qg-do-cla.app já é coberto pelo like abaixo)

-- Visitantes (entrada aberta) que nunca disseram a vila e sumiram há 30 dias: limpa toda semana
create or replace function qg_limpar_visitantes() returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  with velhos as (
    select m.email from members_access m join auth.users u on lower(u.email) = lower(m.email)
    where m.email like 'm-%@qg-do-cla.app' and m.player_tag is null and not m.is_admin
      and coalesce(m.nome, 'Visitante') = 'Visitante'
      and not exists (select 1 from acesso_links l where l.email = m.email and not l.revoked)
      and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
  ), del as (delete from members_access where email in (select email from velhos) returning email)
  delete from auth.users where email in (select email from del);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function qg_limpar_visitantes() from public, anon, authenticated;
select cron.schedule('qg-limpar-visitantes', '17 6 * * 1', $$select public.qg_limpar_visitantes()$$);

-- =====================================================================
-- Quem entra pelo site (ou por link) só vira membro depois de provar a vila
-- com o token de API do jogo (função "cadastro", ação vincular).
-- =====================================================================
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (player_tag is not null or is_admin or email not like 'm-%@qg-do-cla.app')
  );
$$;

create or replace function is_registered() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members_access where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
grant execute on function is_registered() to authenticated;

create or replace function unclaimed_players()
returns table (tag text, name text, th_level int, clan_name text, role text)
language sql stable security definer set search_path = public as $$
  select p.tag, p.name, p.th_level, p.clan_name, p.role from players p
  where is_registered() and p.in_clan and not exists (select 1 from members_access m where m.player_tag = p.tag)
  order by p.clan_name, p.name;
$$;

-- escolher a vila sem token não vale mais
drop function if exists claim_my_village(text);

-- =====================================================================
-- Ferramentas no estilo ClashOS: planejador, plano de guerra, CWL Intel,
-- busca de qualquer tag, histórico da vila, guias, taverna e feedback.
-- =====================================================================
create table if not exists upgrade_plans (
  player_tag  text primary key,
  items       jsonb not null default '[]',
  updated_at  timestamptz not null default now(),
  updated_by  text
);
create table if not exists war_plans (
  war_id       text primary key,
  strategy     text,
  assignments  jsonb not null default '{}',
  notes        text,
  updated_at   timestamptz not null default now(),
  updated_by   text
);
create table if not exists cwl_groups (
  season      text not null,
  clan_tag    text not null,
  league      text,              -- liga no início da temporada
  state       text,
  data        jsonb not null default '{}',   -- clãs do grupo e todas as guerras de todas as rodadas
  updated_at  timestamptz not null default now(),
  primary key (season, clan_tag)
);
create table if not exists tag_lookups (
  tag           text primary key,
  status        text not null default 'pendente' check (status in ('pendente','ok','erro')),
  message       text,
  data          jsonb,
  requested_at  timestamptz not null default now(),
  requested_by  text,
  updated_at    timestamptz
);
create table if not exists village_history (
  player_tag   text not null,
  exported_at  timestamptz not null,
  data         jsonb not null,
  saved_at     timestamptz not null default now(),
  primary key (player_tag, exported_at)
);
create table if not exists guias (
  slug        text primary key,
  titulo      text not null,
  resumo      text,
  conteudo    text,
  ordem       int,
  updated_at  timestamptz not null default now(),
  updated_by  text
);
create table if not exists chat_msgs (
  id          bigserial primary key,
  email       text not null,
  nome        text,
  player_tag  text,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index if not exists chat_msgs_created_idx on chat_msgs (created_at desc);
create table if not exists feedback (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null default 'outro',
  mensagem    text not null check (char_length(mensagem) between 1 and 2000),
  email       text,
  nome        text,
  resolvido   boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table upgrade_plans   enable row level security;
alter table war_plans       enable row level security;
alter table cwl_groups      enable row level security;
alter table tag_lookups     enable row level security;
alter table village_history enable row level security;
alter table guias           enable row level security;
alter table chat_msgs       enable row level security;
alter table feedback        enable row level security;

-- Admin do app ou Líder/Colíder no jogo
create or replace function can_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (ma.is_admin or pl.role in ('leader', 'coLeader'))
  );
$$;
grant execute on function can_lead() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['upgrade_plans','war_plans','cwl_groups','tag_lookups','guias','chat_msgs']
  loop
    execute format('drop policy if exists "core le" on %I', t);
    execute format('create policy "core le" on %I for select to authenticated using (is_member())', t);
  end loop;
end $$;

drop policy if exists "dono grava plano" on upgrade_plans;
create policy "dono grava plano" on upgrade_plans for insert to authenticated with check (can_view_village(player_tag));
drop policy if exists "dono atualiza plano" on upgrade_plans;
create policy "dono atualiza plano" on upgrade_plans for update to authenticated using (can_view_village(player_tag)) with check (can_view_village(player_tag));

drop policy if exists "lider grava plano guerra" on war_plans;
create policy "lider grava plano guerra" on war_plans for insert to authenticated with check (can_lead());
drop policy if exists "lider atualiza plano guerra" on war_plans;
create policy "lider atualiza plano guerra" on war_plans for update to authenticated using (can_lead()) with check (can_lead());

drop policy if exists "ve historico vila" on village_history;
create policy "ve historico vila" on village_history for select to authenticated using (can_view_village(player_tag));
drop policy if exists "dono grava historico vila" on village_history;
create policy "dono grava historico vila" on village_history for insert to authenticated with check (player_tag = my_player_tag());

drop policy if exists "lider cria guia" on guias;
create policy "lider cria guia" on guias for insert to authenticated with check (can_lead());
drop policy if exists "lider edita guia" on guias;
create policy "lider edita guia" on guias for update to authenticated using (can_lead()) with check (can_lead());
drop policy if exists "lider apaga guia" on guias;
create policy "lider apaga guia" on guias for delete to authenticated using (can_lead());

drop policy if exists "apaga propria msg" on chat_msgs;
create policy "apaga propria msg" on chat_msgs for delete to authenticated
  using (is_admin() or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "admin le feedback" on feedback;
create policy "admin le feedback" on feedback for select to authenticated using (is_admin());
drop policy if exists "admin resolve feedback" on feedback;
create policy "admin resolve feedback" on feedback for update to authenticated using (is_admin());

-- Taverna: o nome sai do cadastro (ninguém escreve em nome de outro)
create or replace function chat_send(p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me record; nid bigint; b text := btrim(coalesce(p_body, ''));
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  if b = '' or char_length(b) > 500 then raise exception 'mensagem vazia ou longa demais'; end if;
  select ma.email, ma.player_tag, coalesce(pl.name, ma.nome, ma.username, split_part(ma.email, '@', 1)) as nome into me
    from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(auth.jwt() ->> 'email');
  -- no máximo 10 mensagens por minuto por pessoa
  if (select count(*) from chat_msgs where email = me.email and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'calma! muitas mensagens seguidas';
  end if;
  insert into chat_msgs (email, nome, player_tag, body) values (me.email, me.nome, me.player_tag, b) returning id into nid;
  delete from chat_msgs where created_at < now() - interval '90 days';
  return nid;
end $$;
revoke all on function chat_send(text) from public, anon;
grant execute on function chat_send(text) to authenticated;

create or replace function feedback_send(p_tipo text, p_mensagem text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid; nm text;
begin
  if not is_registered() then raise exception 'sem acesso'; end if;
  if (select count(*) from feedback where lower(email) = lower(auth.jwt() ->> 'email') and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'muitos envios — tente mais tarde';
  end if;
  select coalesce(pl.name, ma.nome, ma.username) into nm from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(auth.jwt() ->> 'email');
  insert into feedback (tipo, mensagem, email, nome) values (left(coalesce(p_tipo, 'outro'), 20), left(btrim(p_mensagem), 2000), auth.jwt() ->> 'email', nm)
    returning id into nid;
  return nid;
end $$;
revoke all on function feedback_send(text, text) from public, anon;
grant execute on function feedback_send(text, text) to authenticated;

-- Busca de qualquer tag: o app pede, o coletor busca no jogo na próxima execução (disparada aqui)
create or replace function request_tag_lookup(p_tag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; ultimo timestamptz;
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  t := '#' || replace(upper(regexp_replace(coalesce(p_tag, ''), '[^0-9A-Za-z]', '', 'g')), 'O', '0');
  if char_length(t) < 4 or char_length(t) > 16 then raise exception 'tag inválida'; end if;
  if (select count(*) from tag_lookups where requested_at > now() - interval '1 hour') >= 40 then
    raise exception 'muitas buscas na última hora — tente mais tarde';
  end if;
  insert into tag_lookups (tag, status, requested_by, requested_at) values (t, 'pendente', auth.jwt() ->> 'email', now())
    on conflict (tag) do update set status = 'pendente', message = null, requested_at = now(), requested_by = excluded.requested_by;
  select max(at) into ultimo from coletor_disparos;
  if ultimo is null or ultimo < now() - interval '2 minutes' then
    begin perform qg_disparar_coletor('busca'); exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true, 'tag', t);
end $$;
revoke all on function request_tag_lookup(text) from public, anon;
grant execute on function request_tag_lookup(text) to authenticated;

-- =====================================================================
-- Calculadora de bônus da Liga: política de pontuação por clã e a hora
-- em que cada ataque apareceu (para o bônus de "ataque cedo").
-- =====================================================================
alter table war_attacks add column if not exists seen_at timestamptz;          -- antigas ficam vazias
alter table war_attacks alter column seen_at set default now();                -- novas: hora da coleta que viu o ataque

create table if not exists bonus_policy (
  clan_tag    text primary key,
  policy      jsonb not null default '{}',
  updated_at  timestamptz not null default now(),
  updated_by  text
);
alter table bonus_policy enable row level security;
drop policy if exists "core le" on bonus_policy;
create policy "core le" on bonus_policy for select to authenticated using (is_member());
drop policy if exists "lider grava politica" on bonus_policy;
create policy "lider grava politica" on bonus_policy for insert to authenticated with check (can_lead());
drop policy if exists "lider atualiza politica" on bonus_policy;
create policy "lider atualiza politica" on bonus_policy for update to authenticated using (can_lead()) with check (can_lead());

-- =====================================================================
-- Ritmo do coletor (≈1.900 min/mês do GitHub Actions):
--   última hora da guerra ............................ a cada 5 min
--   1 h antes até 2 h depois do início / últimas 4 h .. a cada 10 min
--   Liga em andamento (resto do dia) ................. a cada 20 min
--   raides e Jogos do Clã ............................ a cada 30 min
--   resto do tempo ................................... a cada 45 min
-- =====================================================================
create or replace function public.qg_evento_ativo(p_now timestamptz default now()) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from wars w where w.state = 'inWar' and w.end_time > p_now and w.end_time <= p_now + interval '1 hour') then 'guerra_final'
    when exists (select 1 from wars w where
                   (w.start_time between p_now - interval '2 hours' and p_now + interval '1 hour')
                or (w.state = 'inWar' and w.end_time > p_now and w.end_time <= p_now + interval '4 hours')) then 'guerra'
    when exists (select 1 from wars w where w.war_type = 'cwl' and w.state in ('preparation', 'inWar') and w.end_time > p_now) then 'liga'
    -- jogos do clã: dia 22 05:00 UTC até dia 28 11:00 UTC
    when p_now >= make_timestamptz(extract(year from p_now at time zone 'UTC')::int, extract(month from p_now at time zone 'UTC')::int, 22, 5, 0, 0, 'UTC')
     and p_now <= make_timestamptz(extract(year from p_now at time zone 'UTC')::int, extract(month from p_now at time zone 'UTC')::int, 28, 11, 0, 0, 'UTC') then 'jogos'
    -- raides: sexta 07:00 UTC até segunda 08:00 UTC
    when extract(isodow from p_now at time zone 'UTC') in (6, 7)
      or (extract(isodow from p_now at time zone 'UTC') = 5 and extract(hour from p_now at time zone 'UTC') >= 7)
      or (extract(isodow from p_now at time zone 'UTC') = 1 and extract(hour from p_now at time zone 'UTC') < 8) then 'raides'
    else null end
$$;

create or replace function public.qg_coletor_tick() returns text
language plpgsql security definer set search_path = public, vault as $$
declare ev text := qg_evento_ativo(); passo interval; ultimo timestamptz;
begin
  if not exists (select 1 from vault.secrets where name = 'github_token') then return 'sem token'; end if;
  passo := case ev when 'guerra_final' then interval '5 minutes' when 'guerra' then interval '10 minutes'
                   when 'liga' then interval '20 minutes' when 'jogos' then interval '30 minutes'
                   when 'raides' then interval '30 minutes' else interval '45 minutes' end;
  -- conta também as coletas que vieram do agendamento reserva do GitHub e do botão do app
  select greatest((select max(at) from coletor_disparos), (select max(started_at) from collector_runs)) into ultimo;
  if ultimo is not null and ultimo > now() - passo + interval '2 minutes' then return 'cedo'; end if;
  perform qg_disparar_coletor(coalesce(ev, 'agenda'));
  return 'disparado ' || coalesce(ev, 'normal');
end $$;
revoke all on function public.qg_coletor_tick() from public, anon, authenticated;

-- =====================================================================
-- Layouts do clã: cada membro compartilha o link de base do jogo
-- (https://link.clashofclans.com/...), com CV, tipo, foto opcional e votos.
-- =====================================================================
create table if not exists layouts (
  id           uuid primary key default gen_random_uuid(),
  th           int not null check (th between 1 and 25),
  tipo         text not null default 'guerra' check (tipo in ('guerra', 'liga', 'farm', 'trofeus', 'outro')),
  titulo       text not null check (char_length(titulo) between 1 and 60),
  link         text not null check (link ~* '^https://link\.clashofclans\.com/'),
  imagem       text,
  notas        text check (notas is null or char_length(notas) <= 300),
  autor_email  text not null,
  autor_nome   text,
  usos         int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists layouts_th_idx on layouts (th, created_at desc);
create table if not exists layout_votos (
  layout_id  uuid not null references layouts (id) on delete cascade,
  email      text not null,
  primary key (layout_id, email)
);
alter table layouts enable row level security;
alter table layout_votos enable row level security;
drop policy if exists "core le" on layouts;
create policy "core le" on layouts for select to authenticated using (is_member());
drop policy if exists "core le" on layout_votos;
create policy "core le" on layout_votos for select to authenticated using (is_member());
drop policy if exists "apaga proprio layout" on layouts;
create policy "apaga proprio layout" on layouts for delete to authenticated
  using (can_lead() or lower(autor_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create or replace function layout_criar(p_th int, p_tipo text, p_titulo text, p_link text, p_imagem text, p_notas text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid; nm text; em text := auth.jwt() ->> 'email';
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  if btrim(coalesce(p_link, '')) !~* '^https://link\.clashofclans\.com/' then
    raise exception 'Cole o link copiado no jogo (começa com https://link.clashofclans.com/)';
  end if;
  if (select count(*) from layouts where lower(autor_email) = lower(em) and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'muitos layouts seguidos — tente mais tarde';
  end if;
  select coalesce(pl.name, ma.nome, ma.username) into nm from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(em);
  insert into layouts (th, tipo, titulo, link, imagem, notas, autor_email, autor_nome)
    values (p_th, coalesce(nullif(p_tipo, ''), 'guerra'), left(btrim(p_titulo), 60), btrim(p_link), nullif(p_imagem, ''), nullif(left(btrim(coalesce(p_notas, '')), 300), ''), em, nm)
    returning id into nid;
  return nid;
end $$;
create or replace function layout_votar(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare em text := lower(auth.jwt() ->> 'email');
begin
  if not is_member() then raise exception 'sem acesso'; end if;
  if exists (select 1 from layout_votos where layout_id = p_id and email = em) then
    delete from layout_votos where layout_id = p_id and email = em; return false;
  end if;
  insert into layout_votos values (p_id, em); return true;
end $$;
create or replace function layout_usar(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update layouts set usos = usos + 1 where id = p_id and is_member();
$$;
revoke all on function layout_criar(int, text, text, text, text, text) from public, anon;
revoke all on function layout_votar(uuid) from public, anon;
revoke all on function layout_usar(uuid) from public, anon;
grant execute on function layout_criar(int, text, text, text, text, text) to authenticated;
grant execute on function layout_votar(uuid) to authenticated;
grant execute on function layout_usar(uuid) to authenticated;

-- fotos dos layouts (pasta pública "layouts" no Storage); se o Storage recusar, o resto continua
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('layouts', 'layouts', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
    on conflict (id) do update set public = true;
  execute 'drop policy if exists "qg layouts envia" on storage.objects';
  execute $p$create policy "qg layouts envia" on storage.objects for insert to authenticated with check (bucket_id = 'layouts' and public.is_member())$p$;
  execute 'drop policy if exists "qg layouts apaga" on storage.objects';
  execute $p$create policy "qg layouts apaga" on storage.objects for delete to authenticated using (bucket_id = 'layouts' and (owner = auth.uid() or public.can_lead()))$p$;
exception when others then
  raise notice 'storage de layouts não configurado: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
-- Ajustes gerais do QG (uma linha só). exigir_token: ao vincular a vila, pedir o token de API do jogo.
-- Com false, basta escolher a vila ou digitar a tag (Gestão → Identificação).
-- ---------------------------------------------------------------------
create table if not exists qg_ajustes (
  id            int primary key default 1 check (id = 1),
  exigir_token  boolean not null default true,
  acesso_livre  boolean not null default true,
  updated_at    timestamptz not null default now()
);
insert into qg_ajustes (id) values (1) on conflict (id) do nothing;
alter table qg_ajustes enable row level security;
drop policy if exists qg_ajustes_ler on qg_ajustes;
create policy qg_ajustes_ler on qg_ajustes for select to authenticated using (true);
drop policy if exists qg_ajustes_admin on qg_ajustes;
create policy qg_ajustes_admin on qg_ajustes for update to authenticated using (is_admin()) with check (is_admin());
grant select, update on qg_ajustes to authenticated;
alter table qg_ajustes add column if not exists acesso_livre boolean not null default true;

-- Acesso livre (Gestão → Identificação): com acesso_livre ligado, quem abre o site entra direto como
-- visitante e vê o clã; vincular a vila (tag) vira opcional. Desligado, volta a exigir a vila vinculada.
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (player_tag is not null or is_admin or email not like 'm-%@qg-do-cla.app'
           or coalesce((select acesso_livre from qg_ajustes where id = 1), false))
  );
$$;

-- ---------------------------------------------------------------------
-- Líder e colíder viram admin do QG (Gestão → Identificação → "Líder e colíderes são admins").
-- Só vale para vila confirmada: tag_verificada = false quando a pessoa vinculou sem o token do jogo.
-- (null = vínculo feito por um admin ou antes desta regra: confiável.)
-- ---------------------------------------------------------------------
alter table members_access add column if not exists tag_verificada boolean;
alter table qg_ajustes add column if not exists lideres_admin boolean not null default true;

-- vínculo mudado por um admin (Gestão) volta a ser confiável; a função "cadastro" (service role) grava o valor certo
create or replace function members_access_tag_trg() returns trigger
language plpgsql as $$
begin
  if new.player_tag is distinct from old.player_tag and coalesce(auth.role(), '') <> 'service_role' then
    new.tag_verificada := null;
  end if;
  return new;
end $$;
drop trigger if exists members_access_tag on members_access;
create trigger members_access_tag before update on members_access for each row execute function members_access_tag_trg();

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (ma.is_admin
           or (pl.in_clan and pl.role in ('leader', 'coLeader') and coalesce(ma.tag_verificada, true)
               and coalesce((select lideres_admin from qg_ajustes where id = 1), true)))
  );
$$;

create or replace function can_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members_access ma left join players pl on pl.tag = ma.player_tag
    where lower(ma.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (ma.is_admin or (pl.in_clan and pl.role in ('leader', 'coLeader') and coalesce(ma.tag_verificada, true)))
  );
$$;

-- vínculo antigo sem token: desativado (o app usa a função "cadastro", que respeita os ajustes)
do $$ begin
  if to_regprocedure('claim_my_village(text)') is not null then revoke execute on function claim_my_village(text) from authenticated; end if;
end $$;

-- ---------------------------------------------------------------------
-- Histórico de pontuação: resultado guardado de cada temporada da Liga (periodo = '2026-11')
-- e de cada mês de guerras normais (periodo = '2026-11'), com a política usada.
-- ---------------------------------------------------------------------
create table if not exists pontuacao_historico (
  clan_tag    text not null,
  modo        text not null check (modo in ('liga', 'normal')),
  periodo     text not null,
  politica    jsonb not null default '{}',
  resultado   jsonb not null default '[]',   -- [{tag, nome, cv, pos, pontos, aprov, estrelas, triplas, ataques, guerras, perdidos, destaque}]
  guerras     int,
  salvo_em    timestamptz not null default now(),
  salvo_por   text,
  primary key (clan_tag, modo, periodo)
);
alter table pontuacao_historico enable row level security;
drop policy if exists hist_ler on pontuacao_historico;
create policy hist_ler on pontuacao_historico for select to authenticated using (is_member());
drop policy if exists hist_gravar on pontuacao_historico;
create policy hist_gravar on pontuacao_historico for insert to authenticated with check (can_lead());
drop policy if exists hist_atualizar on pontuacao_historico;
create policy hist_atualizar on pontuacao_historico for update to authenticated using (can_lead()) with check (can_lead());
drop policy if exists hist_apagar on pontuacao_historico;
create policy hist_apagar on pontuacao_historico for delete to authenticated using (can_lead());
grant select, insert, update, delete on pontuacao_historico to authenticated;
alter table pontuacao_historico add column if not exists detalhe jsonb not null default '{}';  -- {guerras: [...], resumo: {...}}

-- =====================================================================
-- Ritmo do coletor (repositório público, sem limite de minutos):
--   guerra em batalha (normal, amistosa ou Liga) ........ a cada 1 min
--   preparação/início de guerra, Liga, raides, jogos ...... a cada 5 min
--   resto do tempo ........................................ a cada 10 min
-- O pg_cron verifica a cada minuto; o tick só dispara quando chegou a hora.
-- =====================================================================
create or replace function public.qg_coletor_tick() returns text
language plpgsql security definer set search_path = public, vault as $$
declare ev text := qg_evento_ativo(); passo interval; ultimo timestamptz;
begin
  if not exists (select 1 from vault.secrets where name = 'github_token') then return 'sem token'; end if;
  if exists (select 1 from wars w where w.state = 'inWar' and w.end_time > now()) then ev := 'batalha'; end if;
  passo := case when ev = 'batalha' then interval '1 minute'
                when ev is not null then interval '5 minutes'
                else interval '10 minutes' end;
  -- conta também as coletas que vieram do agendamento reserva do GitHub e do botão do app
  select greatest((select max(at) from coletor_disparos), (select max(started_at) from collector_runs)) into ultimo;
  if ultimo is not null and ultimo > now() - passo + interval '15 seconds' then return 'cedo'; end if;
  perform qg_disparar_coletor(coalesce(ev, 'agenda'));
  return 'disparado ' || coalesce(ev, 'normal');
end $$;
revoke all on function public.qg_coletor_tick() from public, anon, authenticated;
select cron.schedule('qg-coletor', '* * * * *', $$select public.qg_coletor_tick()$$);

-- =====================================================================
-- Avisos automáticos (o app Android confere a tabela avisos a cada ~15 min e notifica):
--   guerra terminou (resultado), Liga começou, rodada da Liga terminou,
--   raides começaram/terminaram, Jogos do Clã começaram/acabando.
-- Os tipos automáticos não aparecem como cartões na página Eventos.
-- =====================================================================
alter table avisos drop constraint if exists avisos_tipo_check;
alter table avisos add constraint avisos_tipo_check check (tipo in ('evento','loja','gratis','aviso','guerra','liga','raide','jogos'));
alter table avisos add column if not exists clan_tag text;

create or replace function qg_aviso_auto(p_tipo text, p_titulo text, p_desc text, p_link text, p_clan text, p_horas int default 12)
returns void language sql security definer set search_path = public as $$
  insert into avisos (tipo, titulo, descricao, link, clan_tag, starts_at, ends_at)
  values (p_tipo, p_titulo, p_desc, p_link, p_clan, now(), now() + make_interval(hours => p_horas));
$$;
revoke all on function qg_aviso_auto(text, text, text, text, text, int) from public, anon, authenticated;

create or replace function qg_fmt(n numeric) returns text language sql immutable as $$
  select replace(to_char(coalesce(n, 0), 'FM999G999G999'), ',', '.')
$$;

create or replace function wars_aviso_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare cla text := coalesce(new.clan_name, (select name from clan where tag = new.clan_tag), 'Nosso clã');
        res text; ico text; liga boolean := new.war_type = 'cwl';
begin
  -- guerra terminou (só as recentes: a primeira coleta de guerras antigas não notifica)
  if tg_op = 'UPDATE' and new.state = 'warEnded' and old.state is distinct from 'warEnded'
     and coalesce(new.end_time, now()) > now() - interval '6 hours' then
    res := case new.result when 'win' then 'Vitória' when 'lose' then 'Derrota' when 'tie' then 'Empate' else 'Fim da guerra' end;
    ico := case new.result when 'win' then '🏆' when 'lose' then '💀' else '🤝' end;
    perform qg_aviso_auto(case when liga then 'liga' else 'guerra' end,
      ico || ' ' || res || '! ' || cla || ' ' || coalesce(new.clan_stars, 0) || ' × ' || coalesce(new.opponent_stars, 0)
        || coalesce(' contra ' || new.opponent_name, ''),
      case when liga then 'Liga · rodada ' || coalesce(new.cwl_round::text, '?') || ' · ' else '' end
        || coalesce(replace(to_char(new.clan_destruction, 'FM990D0'), '.', ','), '0') || '% × '
        || coalesce(replace(to_char(new.opponent_destruction, 'FM990D0'), '.', ','), '0') || '% · '
        || coalesce(new.team_size, 0) || '×' || coalesce(new.team_size, 0) || '. Toque para ver os ataques.',
      '#/guerra/' || new.id, new.clan_tag);
  end if;
  -- Liga começou: primeira guerra da temporada para este clã
  if tg_op = 'INSERT' and liga and coalesce(new.start_time, now()) > now() - interval '1 day'
     and not exists (select 1 from wars w where w.war_type = 'cwl' and w.cwl_season = new.cwl_season
                     and w.clan_tag = new.clan_tag and w.id <> new.id) then
    perform qg_aviso_auto('liga', '🏆 A Liga de Clãs começou! ' || cla,
      'Temporada ' || coalesce(new.cwl_season, '') || ': 7 rodadas, 1 ataque por guerreiro escalado. Capricha na mira! ⚔️',
      '#/cwl', new.clan_tag, 24);
  end if;
  return new;
end $$;
drop trigger if exists wars_aviso on wars;
create trigger wars_aviso after insert or update of state on wars for each row execute function wars_aviso_trg();

create or replace function raids_aviso_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare cla text := coalesce((select name from clan where tag = new.clan_tag), 'Nosso clã');
begin
  if new.state = 'ongoing' and (tg_op = 'INSERT' or old.state is distinct from 'ongoing')
     and new.start_time > now() - interval '12 hours' then
    perform qg_aviso_auto('raide', '🏰 Raides começaram! ' || cla,
      'Fim de semana de ataques à capital: use os seus 5 ataques (6 com o bônus) até segunda.', '#/eventos', new.clan_tag, 24);
  elsif tg_op = 'UPDATE' and new.state = 'ended' and old.state is distinct from 'ended'
     and coalesce(new.end_time, now()) > now() - interval '12 hours' then
    perform qg_aviso_auto('raide', '🏰 Raides encerrados · ' || cla,
      qg_fmt(new.capital_total_loot) || ' de ouro da capital · ' || coalesce(new.total_attacks, 0) || ' ataques · '
        || coalesce(new.raids_completed, 0) || ' capitais completas · ' || qg_fmt(coalesce(new.offensive_reward, 0) + coalesce(new.defensive_reward, 0))
        || ' medalhas. Toque para ver quem atacou.', '#/eventos', new.clan_tag, 24);
  end if;
  return new;
end $$;
drop trigger if exists raids_aviso on raid_seasons;
create trigger raids_aviso after insert or update of state on raid_seasons for each row execute function raids_aviso_trg();

-- Jogos do Clã: começam no dia 22 (05:00 UTC) e acabam no dia 28 (09:00 UTC)
create or replace function qg_aviso_jogos(p_qual text) returns void
language sql security definer set search_path = public as $$
  select qg_aviso_auto('jogos',
    case p_qual when 'inicio' then '🎮 Os Jogos do Clã começaram!' else '⏳ Jogos do Clã: últimas horas!' end,
    case p_qual when 'inicio' then 'Faça as tarefas e ajude o clã a liberar as recompensas da loja dos Jogos.'
                else 'Os Jogos do Clã acabam amanhã cedo. Corre para fechar mais uma tarefa!' end,
    '#/eventos', null, 24);
$$;
revoke all on function qg_aviso_jogos(text) from public, anon, authenticated;
select cron.schedule('qg-jogos-inicio', '10 8 22 * *', $$select public.qg_aviso_jogos('inicio')$$);
select cron.schedule('qg-jogos-fim', '0 21 27 * *', $$select public.qg_aviso_jogos('fim')$$);

-- Força da vila na guerra (heróis, laboratório, pets e equipamentos, da API) e CV efetivo
alter table war_members add column if not exists forca      numeric(5,1);
alter table war_members add column if not exists cv_efetivo numeric(4,1);
alter table war_members add column if not exists forca_det  jsonb;

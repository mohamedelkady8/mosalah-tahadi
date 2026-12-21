-- Contest results for admins, and a fair random draw of winners among a finished contest's participants.

-- ---------------------------------------------------------------------------
-- Results: every participant's first attempt, ranked by score then speed
-- ---------------------------------------------------------------------------
create or replace function public.admin_contest_results(
  p_game_id uuid,
  p_q text default '',
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  rank bigint,
  user_id uuid,
  full_name text,
  phone text,
  email text,
  grade_id uuid,
  score int,
  max_score int,
  duration_ms int,
  created_at timestamptz,
  composed jsonb,
  participants bigint,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := null;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(p_q), '') <> '' then
    pattern := '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with firsts as (
    select distinct on (a.user_id) a.user_id, a.score, a.max_score, a.duration_ms, a.created_at, a.answers -> 'composed' as composed
      from public.attempts a
      join public.profiles p on p.id = a.user_id
     where a.game_id = p_game_id
       and p.role = 'student'
     order by a.user_id, a.created_at
  ),
  ranked as (
    select f.*, rank() over (order by f.score desc, f.duration_ms) as rnk, count(*) over () as n
      from firsts f
  )
  select r.rnk, r.user_id, p.full_name, p.phone, p.email, p.grade_id, r.score, r.max_score, r.duration_ms, r.created_at, r.composed,
         r.n, count(*) over ()
    from ranked r
    join public.profiles p on p.id = r.user_id
   where pattern is null or p.full_name ilike pattern or p.phone ilike pattern or p.email ilike pattern
   order by r.rnk, p.full_name
   limit greatest(1, least(coalesce(p_limit, 50), 500))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

revoke execute on function public.admin_contest_results(uuid, text, int, int) from public, anon;
grant execute on function public.admin_contest_results(uuid, text, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Draws: who won, from which contests, out of how many
-- ---------------------------------------------------------------------------
create table if not exists public.contest_draws (
  id uuid primary key default gen_random_uuid(),
  game_ids uuid[] not null check (cardinality(game_ids) between 1 and 20),
  requested int not null check (requested between 1 and 100),
  participants int not null default 0,
  eligible int not null default 0,
  exclude_previous boolean not null default true,
  -- [{user_id, full_name, game_id, score, max_score, duration_ms}] in the order they were drawn
  winners jsonb not null default '[]'::jsonb check (jsonb_typeof(winners) = 'array'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists contest_draws_created_idx on public.contest_draws (created_at desc);
create index if not exists contest_draws_games_idx on public.contest_draws using gin (game_ids);

alter table public.contest_draws enable row level security;

create policy "admins read draws" on public.contest_draws for select to authenticated
  using ((select public.is_admin()));
create policy "admins delete draws" on public.contest_draws for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.contest_draws from anon, authenticated;
grant select, delete on public.contest_draws to authenticated;

-- Picks p_count different students at random among everyone who took part in any of the contests.
-- Only once they've all ended; with p_exclude_previous, earlier winners of these contests can't win again.
create or replace function public.draw_contest_winners(p_game_ids uuid[], p_count int, p_exclude_previous boolean default true)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_won int;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_game_ids is null or cardinality(p_game_ids) not between 1 and 20 then
    raise exception 'pick_contests' using errcode = '22023';
  end if;
  if p_count is null or p_count not between 1 and 100 then
    raise exception 'bad_count' using errcode = '22023';
  end if;
  if exists (
    select 1
      from unnest(p_game_ids) as x(id)
      left join public.games g on g.id = x.id
     where g.id is null or g.kind <> 'contest' or g.ends_at is null or g.ends_at > now()
  ) then
    raise exception 'not_ended' using errcode = '22023';
  end if;

  with firsts as (
    select distinct on (a.user_id) a.user_id, a.game_id, a.score, a.max_score, a.duration_ms
      from public.attempts a
      join public.profiles p on p.id = a.user_id
     where a.game_id = any (p_game_ids)
       and p.role = 'student'
     order by a.user_id, a.created_at
  ),
  previous as (
    select distinct (w ->> 'user_id')::uuid as user_id
      from public.contest_draws d
     cross join lateral jsonb_array_elements(d.winners) w
     where p_exclude_previous and d.game_ids && p_game_ids
  ),
  pool as (
    select f.* from firsts f where not exists (select 1 from previous pv where pv.user_id = f.user_id)
  ),
  picked as (
    select pl.*, row_number() over (order by gen_random_uuid()) as n from pool pl
  )
  insert into public.contest_draws (game_ids, requested, participants, eligible, exclude_previous, winners, created_by)
  select p_game_ids, p_count, (select count(*) from firsts), (select count(*) from pool), coalesce(p_exclude_previous, true),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'user_id', k.user_id, 'full_name', pr.full_name, 'game_id', k.game_id,
                    'score', k.score, 'max_score', k.max_score, 'duration_ms', k.duration_ms
                  ) order by k.n)
             from picked k
             join public.profiles pr on pr.id = k.user_id
            where k.n <= p_count
         ), '[]'::jsonb),
         (select auth.uid())
  returning id, jsonb_array_length(winners) into v_id, v_won;

  if v_won = 0 then
    raise exception 'no_participants' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

revoke execute on function public.draw_contest_winners(uuid[], int, boolean) from public, anon;
grant execute on function public.draw_contest_winners(uuid[], int, boolean) to authenticated;

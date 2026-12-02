-- The admin students list and its Excel export: filters, sorting and each student's activity in one call.

create index if not exists profiles_created_idx on public.profiles (created_at desc);

create or replace function public.admin_students(
  p_q text default '',
  p_grade text default '',
  p_track uuid default null,
  p_role text default '',
  p_activity text default '',
  p_joined_from date default null,
  p_joined_to date default null,
  p_min_points int default null,
  p_max_points int default null,
  p_sort text default 'new',
  p_limit int default 25,
  p_offset int default 0,
  p_count boolean default true
)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  grade_id uuid,
  track_id uuid,
  role public.user_role,
  points int,
  created_at timestamptz,
  attempts int,
  games int,
  last_played timestamptz,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w text := 'true';
  pattern text;
  ord text;
  needs_stats boolean := p_sort in ('active', 'games');
  stats text := 'left join lateral (
      select count(*)::int as attempts, count(distinct a.game_id)::int as games, max(a.created_at) as last_played
        from public.attempts a
       where a.user_id = p.id
    ) s on true';
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;

  if coalesce(btrim(p_q), '') <> '' then
    pattern := '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    w := w || format(' and (p.full_name ilike %1$L or p.phone ilike %1$L or p.email ilike %1$L)', pattern);
  end if;
  if p_grade = 'none' then
    w := w || ' and p.grade_id is null';
  elsif coalesce(p_grade, '') <> '' then
    w := w || format(' and p.grade_id = %L::uuid', p_grade);
  end if;
  if p_track is not null then
    w := w || format(' and p.track_id = %L::uuid', p_track);
  end if;
  if p_role in ('student', 'admin', 'support') then
    w := w || format(' and p.role = %L::public.user_role', p_role);
  end if;
  if p_joined_from is not null then
    w := w || format(' and p.created_at >= (%L::date)::timestamp at time zone ''Africa/Cairo''', p_joined_from);
  end if;
  if p_joined_to is not null then
    w := w || format(' and p.created_at < (%L::date + 1)::timestamp at time zone ''Africa/Cairo''', p_joined_to);
  end if;
  if p_min_points is not null then
    w := w || format(' and p.points >= %s', p_min_points);
  end if;
  if p_max_points is not null then
    w := w || format(' and p.points <= %s', p_max_points);
  end if;
  w := w || case p_activity
    when 'played' then ' and exists (select 1 from public.attempts a where a.user_id = p.id)'
    when 'never' then ' and not exists (select 1 from public.attempts a where a.user_id = p.id)'
    when 'week' then ' and exists (select 1 from public.attempts a where a.user_id = p.id and a.created_at > now() - interval ''7 days'')'
    when 'month' then ' and exists (select 1 from public.attempts a where a.user_id = p.id and a.created_at > now() - interval ''30 days'')'
    when 'idle' then ' and exists (select 1 from public.attempts a where a.user_id = p.id) and not exists (select 1 from public.attempts a where a.user_id = p.id and a.created_at > now() - interval ''30 days'')'
    else ''
  end;

  ord := case p_sort
    when 'old' then 'x.created_at asc, x.id'
    when 'points' then 'x.points desc, x.created_at desc, x.id'
    when 'name' then 'x.full_name asc, x.id'
    when 'active' then 'x.last_played desc nulls last, x.id'
    when 'games' then 'x.attempts desc, x.points desc, x.id'
    else 'x.created_at desc, x.id'
  end;

  -- Without a stats sort, page first and count activity only for the rows shown.
  if needs_stats then
    return query execute format(
      'select x.id, x.full_name, x.email, x.phone, x.grade_id, x.track_id, x.role, x.points, x.created_at,
              x.attempts, x.games, x.last_played, %s
         from (select p.id, p.full_name, p.email, p.phone, p.grade_id, p.track_id, p.role, p.points, p.created_at,
                      s.attempts, s.games, s.last_played
                 from public.profiles p %s
                where %s) x
        order by %s
        limit %s offset %s',
      case when p_count then 'count(*) over ()' else 'null::bigint' end, stats, w, ord,
      greatest(1, least(p_limit, 1000)), greatest(0, p_offset));
  else
    return query execute format(
      'select x.id, x.full_name, x.email, x.phone, x.grade_id, x.track_id, x.role, x.points, x.created_at,
              s.attempts, s.games, s.last_played, x.total
         from (select p.id, p.full_name, p.email, p.phone, p.grade_id, p.track_id, p.role, p.points, p.created_at,
                      %s as total
                 from public.profiles p
                where %s
                order by %s
                limit %s offset %s) x
         %s
        order by %s',
      case when p_count then 'count(*) over ()' else 'null::bigint' end, w,
      replace(ord, 'x.', 'p.'), greatest(1, least(p_limit, 1000)), greatest(0, p_offset),
      replace(stats, 'p.id', 'x.id'), ord);
  end if;
end;
$$;

revoke all on function public.admin_students(text, text, uuid, text, text, date, date, int, int, text, int, int, boolean) from public, anon;
grant execute on function public.admin_students(text, text, uuid, text, text, date, date, int, int, text, int, int, boolean) to authenticated;

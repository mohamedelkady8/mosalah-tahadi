-- «ظبّط جدولك»: each signed-in student's weekly study plan, so it opens on any device.

create table if not exists public.study_plans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 200000),
  updated_at timestamptz not null default now()
);

alter table public.study_plans enable row level security;

create policy "read own study plan" on public.study_plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy "insert own study plan" on public.study_plans for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update own study plan" on public.study_plans for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own study plan" on public.study_plans for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.study_plans from anon, authenticated;
grant select, insert, update, delete on public.study_plans to authenticated;

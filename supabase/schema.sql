-- A Margem Records: tabelas e regras de acesso (RLS).
-- Cole no Supabase: SQL Editor > New query > Run.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  role text not null check (role in ('admin','artista','investidor','financeiro','marketing','videomaker')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  role text not null check (role in ('admin','artista','investidor','financeiro','marketing','videomaker')),
  status text not null default 'todo' check (status in ('todo','doing','done')),
  position double precision not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Funções auxiliares (security definer evita recursão de RLS em profiles).
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid() and active), false)
$$;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;

-- profiles: cada um lê o próprio; admin lê todos. Escrita só pela Edge Function (service role).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- tasks: qualquer usuário ativo lê e edita (mesma regra atual do front).
drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks
  for all to authenticated
  using (public.current_app_role() is not null)
  with check (public.current_app_role() is not null);

revoke all on public.profiles from anon;
revoke all on public.tasks from anon;

-- Realtime: avisa o app quando uma tarefa muda.
do $$
begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null;
end $$;

-- Permissões de tabela (projetos novos do Supabase não concedem automaticamente).
-- O RLS acima continua restringindo quais linhas cada um enxerga.
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant all on public.profiles to service_role;
grant all on public.tasks to service_role;

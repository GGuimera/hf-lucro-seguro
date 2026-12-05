-- Preço Seguro: accounts, plans and paid-data access.
-- Run once in Supabase: Dashboard > SQL Editor > paste > Run. Safe to re-run.

-- 1. Profiles: one row per user, created automatically at sign-up.
create table if not exists public.perfis (
  id              uuid primary key references auth.users on delete cascade,
  nome            text not null default '',
  papel           text not null default 'produtor' check (papel in ('produtor','agronomo','analista')),
  uf              text,
  plano_ativo     text not null default 'produtor' check (plano_ativo in ('produtor','agronomo','analista')),
  plano_pedido    text not null default 'produtor' check (plano_pedido in ('produtor','agronomo','analista')),
  pago_ate        date,                      -- paid plans expire after this day
  consentimento_em timestamptz,              -- LGPD consent given at sign-up
  criado_em       timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- 2. Helpers (security definer so policies can read tables the caller cannot).
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- Effective plan: a paid plan past its date falls back to produtor.
create or replace function public.plano_efetivo(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when plano_ativo = 'produtor' or (pago_ate is not null and pago_ate >= current_date)
                then plano_ativo else 'produtor' end
    from perfis where id = uid), 'produtor');
$$;

-- 3. Create the profile from sign-up metadata. The plan always starts as produtor.
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  papel text := coalesce(new.raw_user_meta_data->>'papel', 'produtor');
begin
  if papel not in ('produtor','agronomo','analista') then papel := 'produtor'; end if;
  insert into perfis (id, nome, papel, uf, plano_pedido, consentimento_em)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', ''), papel,
          nullif(new.raw_user_meta_data->>'uf', ''), papel,
          case when (new.raw_user_meta_data->>'consentimento') = 'true' then now() end);
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

-- 4. Row rules. Users read their own row and may change only name, state and the plan they ask for.
alter table public.perfis enable row level security;
alter table public.admins enable row level security;

drop policy if exists perfil_ler on public.perfis;
create policy perfil_ler on public.perfis for select using (id = auth.uid() or public.is_admin());

drop policy if exists perfil_editar on public.perfis;
create policy perfil_editar on public.perfis for update using (id = auth.uid() or public.is_admin());

revoke update on public.perfis from authenticated;
grant update (nome, uf, plano_pedido) on public.perfis to authenticated;
-- Only the admin activates plans, through this function (checks is_admin itself).
create or replace function public.ativar_plano(uid uuid, plano text, ate date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  if plano not in ('produtor','agronomo','analista') then raise exception 'invalid plan'; end if;
  update perfis set plano_ativo = plano, plano_pedido = plano,
                    pago_ate = case when plano = 'produtor' then null else ate end
  where id = uid;
end $$;
revoke execute on function public.ativar_plano(uuid, text, date) from public, anon;
grant execute on function public.ativar_plano(uuid, text, date) to authenticated;

drop policy if exists admins_ler on public.admins;
create policy admins_ler on public.admins for select using (user_id = auth.uid());

-- 5. Paid data: private bucket "pago" with folders agronomo/ and analista/.
-- The daily upload uses the service key (bypasses these rules); readers need the right plan.
insert into storage.buckets (id, name, public) values ('pago', 'pago', false)
  on conflict (id) do nothing;

drop policy if exists pago_ler on storage.objects;
create policy pago_ler on storage.objects for select to authenticated using (
  bucket_id = 'pago' and (
    ((storage.foldername(name))[1] = 'agronomo' and public.plano_efetivo(auth.uid()) in ('agronomo','analista'))
    or ((storage.foldername(name))[1] = 'analista' and public.plano_efetivo(auth.uid()) = 'analista')
    or public.is_admin()
  )
);

-- 6. Make yourself admin (once, after creating your own account on the site):
-- insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';

-- Cada linha guarda os dados de uma pessoa, já criptografados no aparelho.
-- O id vem do código secreto e chega no cabeçalho x-vault: sem ele, nada aparece.
create table public.vaults (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  version integer not null default 1 check (version > 0),
  data text not null check (length(data) <= 2000000),
  updated_at timestamptz not null default now()
);

alter table public.vaults enable row level security;
revoke all on public.vaults from anon, authenticated;
grant select on public.vaults to anon;
grant insert (id, version, data) on public.vaults to anon;
grant update (version, data, updated_at) on public.vaults to anon;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon;

-- Limite de cofres, para ninguém esgotar o espaço gratuito. Fica fora da API.
create function private.has_room() returns boolean
language sql stable security definer set search_path = ''
as $$ select count(*) < 200 from public.vaults $$;
revoke all on function private.has_room() from public;
grant execute on function private.has_room() to anon;

create policy "ler o próprio cofre" on public.vaults for select to anon
  using (id = (select current_setting('request.headers', true)::json ->> 'x-vault'));
create policy "criar o próprio cofre" on public.vaults for insert to anon
  with check (
    id = (select current_setting('request.headers', true)::json ->> 'x-vault')
    and (select private.has_room())
  );
create policy "atualizar o próprio cofre" on public.vaults for update to anon
  using (id = (select current_setting('request.headers', true)::json ->> 'x-vault'))
  with check (id = (select current_setting('request.headers', true)::json ->> 'x-vault'));

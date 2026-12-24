-- Imagens e trechos de vídeo dos cards, já criptografados no aparelho.
-- Cada arquivo é gravado uma vez e nunca alterado.
create table public.vault_media (
  vault text not null check (vault ~ '^[0-9a-f]{64}$'),
  id uuid not null,
  data text not null check (length(data) <= 11000000),
  created_at timestamptz not null default now(),
  primary key (vault, id)
);
-- O conteúdo criptografado não comprime: evita gastar processamento à toa.
alter table public.vault_media alter column data set storage external;

alter table public.vault_media enable row level security;
revoke all on public.vault_media from anon, authenticated;
grant select, delete on public.vault_media to anon;
grant insert (vault, id, data) on public.vault_media to anon;

-- Só grava em cofre que existe, até 100 MB por cofre e 300 MB no total.
create function private.has_media_room(target text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.vaults where id = target)
    and pg_catalog.pg_total_relation_size('public.vault_media') < 300000000
    and (select coalesce(sum(octet_length(data)), 0) from public.vault_media where vault = target) < 100000000
$$;
revoke all on function private.has_media_room(text) from public;
grant execute on function private.has_media_room(text) to anon;

create policy "ler a própria mídia" on public.vault_media for select to anon
  using (vault = (select current_setting('request.headers', true)::json ->> 'x-vault'));
create policy "apagar a própria mídia" on public.vault_media for delete to anon
  using (vault = (select current_setting('request.headers', true)::json ->> 'x-vault'));
create policy "enviar a própria mídia" on public.vault_media for insert to anon
  with check (
    vault = (select current_setting('request.headers', true)::json ->> 'x-vault')
    and (select private.has_media_room(current_setting('request.headers', true)::json ->> 'x-vault'))
  );

-- Arquivos grandes estouravam o tempo de um pedido: agora vão em partes.
alter table public.vault_media
  add column part smallint not null default 0 check (part >= 0),
  add column parts smallint not null default 1 check (parts between 1 and 12 and part < parts),
  drop constraint vault_media_pkey,
  add primary key (vault, id, part),
  drop constraint vault_media_data_check,
  add constraint vault_media_data_check check (length(data) <= 1000000);
grant insert (part, parts) on public.vault_media to anon;

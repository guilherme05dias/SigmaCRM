alter type public."ConversationCloseMode" add value if not exists 'WITH_PROMOTION';

alter table public."Settings"
  add column if not exists weekly_promotion_enabled boolean not null default false,
  add column if not exists weekly_promotion_description text,
  add column if not exists weekly_promotion_image_url text,
  add column if not exists weekly_promotion_storage_path text,
  add column if not exists weekly_promotion_file_name text,
  add column if not exists weekly_promotion_mime_type text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'weekly-promotions',
  'weekly-promotions',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

update public."Settings"
set "closingMessage" = 'Atendimento encerrado. Se precisar de algo, envie uma nova mensagem.'
where lower(coalesce("closingMessage", '')) like '%1 a 10%'
  and (
    lower("closingMessage") like '%avalia%'
    or lower("closingMessage") like '%nota%'
  );

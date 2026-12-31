create table if not exists db_backups (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  user_id    text not null,
  label      text not null default '',
  payload    jsonb not null
);

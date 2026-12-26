create table if not exists portrait_uses (
  id         bigserial primary key,
  user_id    text not null,
  created_at timestamptz not null default now()
);

create index if not exists portrait_uses_created_idx on portrait_uses (created_at);
create index if not exists portrait_uses_user_created_idx on portrait_uses (user_id, created_at);

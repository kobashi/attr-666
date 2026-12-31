create table if not exists maintainers (
  user_id    text primary key,
  created_at timestamptz not null default now()
);

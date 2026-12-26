create table if not exists shared_keywords (
  name       text primary key,
  cat        text not null,
  side       text not null,
  user_id    text not null,
  created_at timestamptz not null default now()
);

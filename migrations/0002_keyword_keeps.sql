create table if not exists keyword_keeps (
  name       text primary key,
  count      integer not null default 0,
  updated_at timestamptz not null default now()
);

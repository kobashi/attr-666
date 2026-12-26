create table if not exists usage_counters (
  scope      text primary key,
  draws      integer not null default 0,
  portraits  integer not null default 0,
  updated_at timestamptz not null default now()
);

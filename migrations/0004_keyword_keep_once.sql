create table if not exists keyword_keep_once (
  client_id  text not null,
  name       text not null,
  created_at timestamptz not null default now(),
  primary key (client_id, name)
);

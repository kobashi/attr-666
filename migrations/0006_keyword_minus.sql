alter table keyword_keeps add column if not exists minus integer not null default 0;

create table if not exists keyword_minus_once (
  client_id  text not null,
  name       text not null,
  created_at timestamptz not null default now(),
  primary key (client_id, name)
);

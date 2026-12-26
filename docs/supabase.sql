create table events (
  id bigserial primary key,
  session_id text not null,
  first_name text not null default '',
  type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index events_session_idx on events (session_id);
alter table events enable row level security; -- no public policies; backend key only

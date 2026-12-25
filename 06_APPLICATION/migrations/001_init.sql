create table users (
  id uuid primary key default gen_random_uuid(), email text not null unique, name text not null, pw_hash text not null,
  recovery_hash text not null, adult_confirmed_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table sessions (token_hash text primary key, user_id uuid not null references users on delete cascade, expires_at timestamptz not null);
create index sessions_user on sessions(user_id);
create table rate_limits (key text primary key, window_start timestamptz not null, hits integer not null);

create table associations (
  id uuid primary key default gen_random_uuid(), name text not null, owner_id uuid not null references users on delete cascade,
  join_code text not null unique, plan_until date, created_at timestamptz not null default now()
);
create index associations_owner on associations(owner_id);

create table teams (
  id uuid primary key default gen_random_uuid(), name text not null, sport text not null, season text not null,
  opening_cents integer not null default 0, opening_date date not null,
  association_id uuid references associations on delete set null,
  approval_threshold_cents integer check (approval_threshold_cents > 0),
  parent_token text not null unique, pay_to text not null default '', plan_until date, is_sample boolean not null default false,
  closed_on date, created_at timestamptz not null default now()
);
create index teams_association on teams(association_id);
create table members (
  team_id uuid not null references teams on delete cascade, user_id uuid not null references users on delete cascade,
  role text not null check (role in ('treasurer','signer')), primary key (team_id, user_id)
);
create index members_user on members(user_id);
create table invites (token_hash text primary key, team_id uuid not null references teams on delete cascade, expires_at timestamptz not null);
create index invites_team on invites(team_id);

create table families (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade,
  label text not null, contact text not null default '', aliases text[] not null default '{}',
  fee_override_cents integer check (fee_override_cents >= 0), token text not null unique, archived boolean not null default false,
  created_at timestamptz not null default now(), unique (id, team_id)
);
create index families_team on families(team_id);
create table budget_lines (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade,
  kind text not null check (kind in ('income','expense')), category text not null, label text not null,
  amount_cents integer not null check (amount_cents >= 0), created_at timestamptz not null default now(),
  seq bigint generated always as identity
);
create index budget_lines_team on budget_lines(team_id);
create table budget_versions (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade, version integer not null,
  lines jsonb not null, fee_cents integer not null, expense_cents integer not null, income_cents integer not null,
  reapproval boolean not null default false, note text not null default '', published_at timestamptz not null default now(), unique (team_id, version)
);
create table budget_votes (
  version_id uuid not null references budget_versions on delete cascade, family_id uuid not null references families on delete cascade,
  vote text not null check (vote in ('approve','question')), comment text not null default '', voted_at timestamptz not null default now(),
  primary key (version_id, family_id)
);
create index budget_votes_family on budget_votes(family_id);
create table instalments (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade,
  label text not null, due_date date not null, amount_cents integer not null check (amount_cents > 0)
);
create index instalments_team on instalments(team_id);

create table transactions (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade,
  kind text not null check (kind in ('income','expense')), category text not null, description text not null default '',
  amount_cents integer not null check (amount_cents > 0), date date not null, family_id uuid,
  status text not null default 'posted' check (status in ('posted','pending','rejected','void')),
  cash boolean not null default true, cleared_on date, group_id uuid, void_reason text not null default '',
  created_by uuid references users on delete set null, decided_by uuid references users on delete set null, created_at timestamptz not null default now(),
  foreign key (family_id, team_id) references families (id, team_id), unique (id, team_id)
);
create index transactions_team on transactions(team_id, date);
create index transactions_family on transactions(family_id);
create table receipts (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade,
  transaction_id uuid not null, mime text not null, data bytea not null, created_at timestamptz not null default now(),
  foreign key (transaction_id, team_id) references transactions (id, team_id) on delete cascade
);
create index receipts_txn on receipts(transaction_id);
create table bank_rows (
  id uuid primary key default gen_random_uuid(), team_id uuid not null references teams on delete cascade, import_id uuid not null,
  date date not null, description text not null, amount_cents integer not null, fingerprint text not null,
  status text not null default 'new' check (status in ('new','matched','ignored')), transaction_id uuid, created_txn boolean not null default false, seq bigint generated always as identity,
  created_at timestamptz not null default now(), unique (team_id, fingerprint),
  foreign key (transaction_id, team_id) references transactions (id, team_id)
);
create index bank_rows_txn on bank_rows(transaction_id);
create table reconciliations (
  team_id uuid not null references teams on delete cascade, month text not null, statement_cents integer not null, book_cents integer not null,
  difference_cents integer not null, note text not null default '', done_by uuid references users on delete set null, done_at timestamptz not null default now(),
  primary key (team_id, month)
);
create table activity (
  id bigint generated always as identity primary key, team_id uuid not null references teams on delete cascade,
  user_id uuid references users on delete set null, action text not null, detail text not null default '', at timestamptz not null default now()
);
create index activity_team on activity(team_id, id desc);
create table orders (
  id uuid primary key default gen_random_uuid(), user_id uuid references users on delete set null, plan text not null check (plan in ('season','association')),
  team_id uuid references teams on delete cascade, association_id uuid references associations on delete cascade,
  amount_cents integer not null, mode text not null check (mode = 'test'), created_at timestamptz not null default now()
);
create index orders_team on orders(team_id);

-- The app connects as the table owner, which bypasses these. They shut the door on hosts that expose tables through a public API.
do $$ declare t text; begin
  foreach t in array array['users','sessions','rate_limits','associations','teams','members','invites','families','budget_lines','budget_versions','budget_votes','instalments','transactions','receipts','bank_rows','reconciliations','activity','orders']
  loop execute format('alter table %I enable row level security', t); end loop; end $$;

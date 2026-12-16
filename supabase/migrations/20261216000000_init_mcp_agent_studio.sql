-- MCP Agent Studio — initial schema, RLS, and grants
--
-- Scope: the server registry (remote https + local stdio), discovered tools,
-- agents, and the two join tables that define an agent's tool set.
-- Bearer tokens live in mcp_server_secrets, which is SERVICE-ROLE ONLY.

-- ---------------------------------------------------------------------------
-- updated_at trigger helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- mcp_servers — one row per registered MCP server
-- ---------------------------------------------------------------------------
create table public.mcp_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  transport text not null,
  url text,
  command text,
  args jsonb not null default '[]'::jsonb,
  env_var_names jsonb not null default '[]'::jsonb,
  auth_type text not null default 'none',
  discovery_status text not null default 'not_applicable',
  discovery_error text,
  last_discovered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mcp_servers_name_not_blank check (char_length(btrim(name)) > 0),
  constraint mcp_servers_transport_check check (transport in ('http', 'stdio')),
  constraint mcp_servers_auth_type_check check (auth_type in ('none', 'bearer')),
  constraint mcp_servers_discovery_status_check
    check (discovery_status in ('ok', 'error', 'not_applicable')),
  -- Remote servers: https only, never loopback. Defence in depth — the
  -- mcp-discover Edge Function re-validates before any outbound request.
  constraint mcp_servers_remote_url_check check (
    transport <> 'http' or (
      url is not null
      and url ~* '^https://'
      and url !~* '^https://(localhost|127\.|0\.0\.0\.0|\[::1\])'
    )
  ),
  constraint mcp_servers_stdio_command_check
    check (transport <> 'stdio' or command is not null)
);

create index mcp_servers_user_id_idx on public.mcp_servers (user_id);

-- No duplicate registrations of the same remote URL per user.
create unique index mcp_servers_user_url_key
  on public.mcp_servers (user_id, url)
  where transport = 'http';

-- ---------------------------------------------------------------------------
-- mcp_server_secrets — per-server bearer token. SERVICE ROLE ONLY.
-- RLS is enabled and there is deliberately NO policy, and no grant to
-- anon/authenticated: this table can never be read or written from the
-- browser. The mcp-server-secret Edge Function verifies ownership first, then
-- writes with the service-role client; mcp-discover reads with it.
-- ---------------------------------------------------------------------------
create table public.mcp_server_secrets (
  server_id uuid primary key references public.mcp_servers (id) on delete cascade,
  bearer_token text not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- mcp_tools — tools discovered from a remote server via tools/list
-- ---------------------------------------------------------------------------
create table public.mcp_tools (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  server_id uuid not null references public.mcp_servers (id) on delete cascade,
  name text not null,
  description text,
  input_schema jsonb,
  annotations jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mcp_tools_server_name_key unique (server_id, name),
  constraint mcp_tools_name_not_blank check (char_length(btrim(name)) > 0)
);

create index mcp_tools_server_id_idx on public.mcp_tools (server_id);
create index mcp_tools_user_id_idx on public.mcp_tools (user_id);

-- ---------------------------------------------------------------------------
-- agents — saved agent definitions
-- ---------------------------------------------------------------------------
create table public.agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Untitled agent',
  model text not null default '',
  instructions text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index agents_user_id_idx on public.agents (user_id);

-- ---------------------------------------------------------------------------
-- agent_tools — an agent's selected remote tools (ordered)
-- ---------------------------------------------------------------------------
create table public.agent_tools (
  agent_id uuid not null references public.agents (id) on delete cascade,
  tool_id uuid not null references public.mcp_tools (id) on delete cascade,
  position integer not null default 0,
  primary key (agent_id, tool_id)
);

create index agent_tools_tool_id_idx on public.agent_tools (tool_id);

-- ---------------------------------------------------------------------------
-- agent_servers — attached stdio servers (they contribute a server, not
-- individual tools, since stdio servers are config-only in this version)
-- ---------------------------------------------------------------------------
create table public.agent_servers (
  agent_id uuid not null references public.agents (id) on delete cascade,
  server_id uuid not null references public.mcp_servers (id) on delete cascade,
  position integer not null default 0,
  primary key (agent_id, server_id)
);

create index agent_servers_server_id_idx on public.agent_servers (server_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger mcp_servers_set_updated_at
  before update on public.mcp_servers
  for each row execute function public.set_updated_at();

create trigger mcp_server_secrets_set_updated_at
  before update on public.mcp_server_secrets
  for each row execute function public.set_updated_at();

create trigger mcp_tools_set_updated_at
  before update on public.mcp_tools
  for each row execute function public.set_updated_at();

create trigger agents_set_updated_at
  before update on public.agents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security — enabled on every table
-- ---------------------------------------------------------------------------
alter table public.mcp_servers enable row level security;
alter table public.mcp_server_secrets enable row level security;
alter table public.mcp_tools enable row level security;
alter table public.agents enable row level security;
alter table public.agent_tools enable row level security;
alter table public.agent_servers enable row level security;

-- Owner-scoped policies for the user's own rows.
create policy "mcp_servers_owner_all"
  on public.mcp_servers
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "mcp_tools_owner_all"
  on public.mcp_tools
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.mcp_servers s
      where s.id = mcp_tools.server_id and s.user_id = (select auth.uid())
    )
  );

create policy "agents_owner_all"
  on public.agents
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "agent_tools_owner_all"
  on public.agent_tools
  for all
  to authenticated
  using (
    exists (
      select 1 from public.agents a
      where a.id = agent_tools.agent_id and a.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.agents a
      where a.id = agent_tools.agent_id and a.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.mcp_tools t
      where t.id = agent_tools.tool_id and t.user_id = (select auth.uid())
    )
  );

create policy "agent_servers_owner_all"
  on public.agent_servers
  for all
  to authenticated
  using (
    exists (
      select 1 from public.agents a
      where a.id = agent_servers.agent_id and a.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.agents a
      where a.id = agent_servers.agent_id and a.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.mcp_servers s
      where s.id = agent_servers.server_id and s.user_id = (select auth.uid())
    )
  );

-- mcp_server_secrets: RLS enabled, intentionally NO policies.
-- Nothing in anon/authenticated can select, insert, update or delete.

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.mcp_servers,
  public.mcp_tools,
  public.agents,
  public.agent_tools,
  public.agent_servers
  to authenticated;

revoke all on public.mcp_server_secrets from anon, authenticated;

grant all on
  public.mcp_servers,
  public.mcp_server_secrets,
  public.mcp_tools,
  public.agents,
  public.agent_tools,
  public.agent_servers
  to service_role;

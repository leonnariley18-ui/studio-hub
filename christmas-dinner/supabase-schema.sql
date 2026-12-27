-- Christmas Dinner Planner — isolated in its own Postgres schema so it
-- never touches studio_hub, the weed tracker, or the ledger app sharing
-- this same Supabase project. See /SUPABASE_MULTI_APP.md for why that's safe.

create schema if not exists xmas_dinner;

-- ---------- Mostly-static reference tables ----------

create table if not exists xmas_dinner.people (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
insert into xmas_dinner.people (name) values ('Me'), ('Kyle'), ('Mom')
  on conflict (name) do nothing;

create table if not exists xmas_dinner.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
insert into xmas_dinner.stores (name) values ('Esposito Meat Market'), ('Grocery')
  on conflict (name) do nothing;

create table if not exists xmas_dinner.places (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
insert into xmas_dinner.places (name) values ('Oven'), ('Stovetop'), ('Counter'), ('Fridge'), ('Bar')
  on conflict (name) do nothing;

-- ---------- Dishes (the goal is 1:1 with its dish, so it lives here
-- directly rather than as a separate table) ----------

create table if not exists xmas_dinner.dishes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '🍽️',
  owner_id uuid references xmas_dinner.people(id) on delete set null,
  goal_name text not null,
  goal_done boolean not null default false,
  goal_flagged boolean not null default false,
  -- task ids the goal waits on — goals wait on tasks only, never ingredients
  goal_waits_for uuid[] not null default '{}',
  sort_order int not null default 0,
  recipe_photo_url text,
  created_at timestamptz not null default now()
);

alter table xmas_dinner.dishes add column if not exists recipe_photo_url text;
alter table xmas_dinner.timelines add column if not exists completed boolean not null default false;

-- ---------- Timelines (shopping/prep/cooking; checklist or run-of-show) ----------

create table if not exists xmas_dinner.timelines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('shopping', 'prep', 'cooking')),
  style text not null check (style in ('checklist', 'runofshow')),
  day date,
  group_by text not null default 'dish' check (group_by in ('dish', 'store', 'none')),
  end_with_dinner boolean not null default false,
  dinner_time text not null default '4:00',
  sort_order int not null default 0,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Ingredients (dish_id null = a loose item not tied to any dish) ----------

create table if not exists xmas_dinner.ingredients (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid references xmas_dinner.dishes(id) on delete cascade,
  name text not null,
  amount text,
  store_id uuid references xmas_dinner.stores(id) on delete set null,
  bought boolean not null default false,
  timeline_id uuid references xmas_dinner.timelines(id) on delete set null,
  sort_order int not null default 0
);

alter table xmas_dinner.ingredients alter column dish_id drop not null;

-- ---------- Tasks (dish_id null = a loose task not tied to any dish) ----------

create table if not exists xmas_dinner.tasks (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid references xmas_dinner.dishes(id) on delete cascade,
  name text not null,
  done boolean not null default false,
  -- refs this task waits on: [{"type": "ingredient"|"task", "id": "<uuid>"}, ...]
  waits_for jsonb not null default '[]'::jsonb,
  timeline_id uuid references xmas_dinner.timelines(id) on delete set null,
  flagged boolean not null default false,
  sort_order int not null default 0
);

-- ---------- Timeline items — ordering (and, for run-of-show, time/duration/
-- place) for whatever an ingredient/task/goal is scheduled onto a timeline ----------

create table if not exists xmas_dinner.timeline_items (
  id uuid primary key default gen_random_uuid(),
  timeline_id uuid not null references xmas_dinner.timelines(id) on delete cascade,
  ref_type text not null check (ref_type in ('ingredient', 'task', 'goal')),
  ref_id uuid not null, -- points at ingredients.id, tasks.id, or dishes.id (for a goal)
  sort_order int not null default 0,
  time text,
  duration text,
  place_id uuid references xmas_dinner.places(id) on delete set null
);

-- ---------- Seed dishes (everything else starts empty per the spec) ----------

insert into xmas_dinner.dishes (name, emoji, goal_name, sort_order)
select v.name, v.emoji, v.name || ' ready', v.sort_order
from (values
  ('Corned beef brisket', '🥩', 0),
  ('Duck legs', '🦆', 1),
  ('Mac & cheese', '🧀', 2),
  ('Candied yams', '🍠', 3),
  ('Brussels sprouts', '🥦', 4),
  ('Creamed spinach', '🥬', 5),
  ('Stuffing muffins', '🧁', 6),
  ('Bajan rum punch', '🍹', 7)
  -- 'Apple fizz mocktail' (sort_order 8) deliberately removed from this
  -- seed list — it was renamed in the app to 'Sparkling Honeycrisp Sorrel
  -- Punch'. Leaving the old name here would let a future re-run of this
  -- file reseed a duplicate 0%-progress dish under the old name, since
  -- the `where not exists` guard below only checks by exact name.
) as v(name, emoji, sort_order)
where not exists (select 1 from xmas_dinner.dishes d where d.name = v.name);

-- Stuffing muffins is Mom's dish per the spec.
update xmas_dinner.dishes set owner_id = (select id from xmas_dinner.people where name = 'Mom')
where name = 'Stuffing muffins' and owner_id is null;

-- ---------- Row Level Security, scoped only to these tables in this schema ----------

alter table xmas_dinner.people enable row level security;
alter table xmas_dinner.stores enable row level security;
alter table xmas_dinner.places enable row level security;
alter table xmas_dinner.dishes enable row level security;
alter table xmas_dinner.timelines enable row level security;
alter table xmas_dinner.ingredients enable row level security;
alter table xmas_dinner.tasks enable row level security;
alter table xmas_dinner.timeline_items enable row level security;

-- No login for this planner (personal use) — anon key gets full access,
-- but ONLY to xmas_dinner tables. Nothing outside this schema is touched.
drop policy if exists "anon full access" on xmas_dinner.people;
drop policy if exists "anon full access" on xmas_dinner.stores;
drop policy if exists "anon full access" on xmas_dinner.places;
drop policy if exists "anon full access" on xmas_dinner.dishes;
drop policy if exists "anon full access" on xmas_dinner.timelines;
drop policy if exists "anon full access" on xmas_dinner.ingredients;
drop policy if exists "anon full access" on xmas_dinner.tasks;
drop policy if exists "anon full access" on xmas_dinner.timeline_items;
create policy "anon full access" on xmas_dinner.people for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.stores for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.places for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.dishes for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.timelines for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.ingredients for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.tasks for all using (true) with check (true);
create policy "anon full access" on xmas_dinner.timeline_items for all using (true) with check (true);

-- ---------- App settings (single-row: the whole-planner lock) ----------

create table if not exists xmas_dinner.app_settings (
  id int primary key default 1,
  locked boolean not null default false,
  constraint app_settings_singleton check (id = 1)
);
insert into xmas_dinner.app_settings (id, locked) values (1, false)
  on conflict (id) do nothing;
alter table xmas_dinner.app_settings enable row level security;
drop policy if exists "anon full access" on xmas_dinner.app_settings;
create policy "anon full access" on xmas_dinner.app_settings for all using (true) with check (true);
grant all on xmas_dinner.app_settings to anon, authenticated;

grant usage on schema xmas_dinner to anon, authenticated;
grant all on all tables in schema xmas_dinner to anon, authenticated;
alter default privileges in schema xmas_dinner grant all on tables to anon, authenticated;

-- This whole file is safe to re-run any time (idempotent) — do that
-- whenever it changes rather than hand-picking new lines.
--
-- After running this file in the Supabase SQL editor, one manual step:
-- Settings -> API -> Data API -> "Exposed schemas" -> add xmas_dinner.
-- The REST API only serves schemas listed there.

# Studio Index

Leonna's personal dashboard for active apps, Claude projects, linked docs, and future-idea notes — manually curated, persisted in Supabase.

## Structure

| Path | What it is |
|------|------------|
| `index.html`, `app.js`, `styles.css` | The dashboard itself |
| `config.js` | Supabase project URL + anon key |
| `supabase-schema.sql` | One-time schema setup — run in the Supabase SQL editor |
| `fitness-hq/` | The original Fitness HQ app suite (workout logger, yoga coach, meal plans, etc.) — back up and running after some dormant months, content refresh in progress |
| `christmas-dinner/` | Christmas Dinner Planner — cozy-town planning app for Dec 25 dinner (dishes, shopping, timelines, run-of-show). Phase 1 only so far: schema + connection scaffold, real screens still being built. |

## One-time Supabase setup

1. Open your Supabase project's SQL editor and run `supabase-schema.sql`. This creates a `studio_hub` schema with its own `categories`, `entries`, and `linked_docs` tables — isolated from any other app sharing this project (see `SUPABASE_MULTI_APP.md` for why that's safe).
2. In **Settings → API → Data API → Exposed schemas**, add `studio_hub` to the list. The REST API only serves schemas listed there.
3. That's it — `config.js` already points at your project.

Christmas Dinner Planner uses the same Supabase project, isolated in its own `xmas_dinner` schema: run `christmas-dinner/supabase-schema.sql` the same way and add `xmas_dinner` to Exposed schemas too.

## Data model

Every entry is one of three types, each with a colored left rail on its card:

- **App/Site** — something live with a URL and status
- **Project** — a Claude canvas/spec, no live URL required
- **Future note** — just title, description, and tags; a placeholder for later

Apps and Projects can carry any number of custom key/value fields (`stack`, `last commit`, `sync source` — whatever fits) and any number of linked docs/files (repo, design doc, canvas link), shown as chips on the card. Categories are created on the fly from the entry form — nothing is pre-seeded.

## Views

- **Decorated** (default landing) — pinned entries only, tap the 🍫👑 avatar for the full ledger
- **Detailed** — grouped card grid or a flat chronological log, filterable by category

Day/night is a manual toggle (top right), independent of system theme, and applies to both views.

## Live Site
[leonnariley18-ui.github.io/studio-hub](https://leonnariley18-ui.github.io/studio-hub)

Fitness HQ: [leonnariley18-ui.github.io/studio-hub/fitness-hq](https://leonnariley18-ui.github.io/studio-hub/fitness-hq) — back up and running (PWA install, nav, and offline caching all fixed after the move), but content is still a work in progress as older reference pages get revisited and updated.

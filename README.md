# Studio Index

Leonna's personal dashboard for active apps, Claude projects, linked docs, and future-idea notes — manually curated, persisted in Supabase.

## Structure

| Path | What it is |
|------|------------|
| `index.html`, `app.js`, `styles.css` | The dashboard itself |
| `config.js` | Supabase project URL + anon key |
| `supabase-schema.sql` | One-time schema setup — run in the Supabase SQL editor |
| `fitness-hq/` | The original Fitness HQ app suite (workout logger, yoga coach, meal plans, etc.) — back up and running after some dormant months, content refresh in progress |
| `christmas-dinner/` | Christmas Dinner Planner — cozy-town planning app for Dec 25 dinner. 🎄 Completed Dec 25, 2026, and now locked as a read-only keepsake — dish pages with ingredients/tasks/a locking goal, a shopping list groupable by dish or store, timelines (checklist or run-of-show) with drag-reorder and dependency locking, print-friendly templates, a phone layout, and a day/night toggle, all kept exactly as they were on the day. Live link still works, just nothing editable anymore. |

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

## Christmas Dinner Planner

A standalone planning app for Dec 25 dinner, isolated in its own `christmas-dinner/` folder and its own `xmas_dinner` Supabase schema.

- **Home** — a dish grid with per-dish progress (ingredients bought, tasks done), plus a "Ready to do" panel of unlocked tasks across every dish.
- **Dish pages** — ingredients and tasks per dish, each task's "waits for" dependencies gate it with a lock icon until satisfied, and a candy-cane-bordered goal card tracks the dish's own finish line. Tasks can be assigned to Me, Kyle, or Mom.
- **Shopping** — every ingredient across every dish in one checklist, groupable by dish or store, with loose "Extras" items that aren't tied to any dish. Stores can be added or renamed right from the app.
- **Timelines** — build as many as you want (prep lists, the Christmas Day run-of-show, etc.), each either a simple checklist or a full run-of-show with times, durations, places, and drag-to-reorder. Items are only addable once their dependencies are unlocked, and a timeline can be deleted (with confirmation) without touching anything on the dish pages it pulled from.
- **Print** — a clean, always-light print template for the shopping list and any run-of-show, independent of the on-screen day/night theme.
- **Phone layout** — a bottom tab bar replaces the sidebar, decorative animation is dropped where it's not worth the cost, and laptop-only actions (printing, reordering, editing dependencies) show a note to finish those on a laptop instead.
- **Day/night toggle** — remembers your choice per device, intensifies the string-light/fireplace glow and adds falling snow at night, and never touches the print templates.
- Delete-with-undo on ingredients/tasks, and a "dependency reopened" flag if something a finished task depended on gets unchecked again.

## Live Site
[leonnariley18-ui.github.io/studio-hub](https://leonnariley18-ui.github.io/studio-hub)

Fitness HQ: [leonnariley18-ui.github.io/studio-hub/fitness-hq](https://leonnariley18-ui.github.io/studio-hub/fitness-hq) — back up and running (PWA install, nav, and offline caching all fixed after the move), but content is still a work in progress as older reference pages get revisited and updated.

Christmas Dinner Planner: [leonnariley18-ui.github.io/studio-hub/christmas-dinner](https://leonnariley18-ui.github.io/studio-hub/christmas-dinner)

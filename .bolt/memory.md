# Project memory

## Product intent & audience

- AutoParts POS (point-of-sale) system for auto parts retail/management.

## Brand personality & voice

- Not yet established; no UI copy or branding artifacts reviewed.

## Visual design & UX direction

- Frontend app exists with source + pre-built files ready to deploy; visual/aesthetic details not yet reviewed.

## Decisions, constraints & rationale

- **Stack:** Node.js + Express backend; `mysql2` driver; MySQL/MariaDB database.
- **Runtime:** Node 22 available in dev environment.
- **Migrations:** 8 SQL migration files using MySQL-specific syntax (`TINYINT`, `ENUM`, `ENGINE=InnoDB`, `DELIMITER` blocks, stored routines, triggers). File `003_routines.sql` contains stored procedures and triggers that would need reimplementation if ported to Postgres.
- **Postgres/Supabase porting:** Two Postgres/Supabase migration files have been created, indicating partial porting effort has begun.
- **Project structure:** Server code under `server/src/`; env config at `server/.env`; migration files, seed data (admin user), and demo data; README and config templates present.
- **Frontend:** Complete frontend app exists (source + pre-built output); structure not yet explored in detail.
- **DB constraint:** No MySQL/MariaDB installed in current environment; only Supabase (Postgres) available. Running as-is requires user-provided MySQL connection details. Porting to Postgres would be a substantial rewrite across migrations, seeds, and data-access layer.
- **Setup path (pending user choice):** Option 1 — run with user's MySQL (write `server/.env`, install deps, run migrations, seed admin, start server). Option 2 — port to Supabase/Postgres. Option 3 — install MySQL locally, then Option 1.
- **Packaging:** `autoparts-pos.zip` created at project root using a Node zip utility library; excludes `node_modules` and env/secrets files.

## Open questions & assumptions

- User has not yet chosen between using own MySQL vs porting to Postgres.
- Assuming standard Node/Express setup: `npm install` then run migrations + seed + `npm start` (exact scripts not confirmed).
- DB schema details (tables, relationships) beyond migration filenames not yet reviewed.
- Frontend tech stack and structure not yet explored.
- User intent for zip export unclear — may be for backup, sharing, or migration off Bolt.
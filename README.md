# AutoParts POS — Single-URL Edition (MySQL / MariaDB, cPanel)

Car spare-parts POS, inventory, CRM, procurement, dues, ledger, finance, reports, roles and audit.
**One Node.js process serves both the app and the API on the same URL** (e.g. `https://pos.yourshop.com`
for pages and `https://pos.yourshop.com/api/v1/...` for data). There is no second backend URL to configure.

## What changed in this release
- **Single URL**: the app always calls `/api/v1` on its own domain. `VITE_API_URL` and CORS setup are no longer needed.
- **Login loop fixed**: many cPanel hosts strip the `Authorization` header before it reaches Node, so every request
  after "Welcome back" was rejected and the app bounced back to sign-in. The app now also sends the token in
  `X-Access-Token`, and it signs out cleanly instead of refreshing forever if a session is truly invalid.
- **Sign in with username or email** (same password). Changing a username or email in Settings or Users & Roles
  takes effect immediately; login email and profile email are kept in sync by the server and by database triggers
  (migration 007). Duplicate usernames/emails are rejected.
- **Labour charges**: add one or more labour lines to an invoice in POS Billing (migration 008, table `invoice_labor`,
  column `invoices.labor_total`). Labour shows on the invoice view and printout and is included in totals and dues.
- **Vehicle-number search**: find customers by registration / chassis / engine number in Customers and in POS Billing.
- **Lighter on the server**: DB pool 5 with idle timeout, gzip compression, long-term caching of built files,
  request logs off in production. A **pre-built app is included in `app/dist`**, so you don't have to build on the server.
- New AI Auto Parts logo + favicon, redesigned sign-in screen and dashboard look.

## Updating an existing installation (keeps all data)
1. Back up your database (cPanel → phpMyAdmin → Export) and your current files.
2. Upload this package over the old one. Keep your existing `server/.env`; remove `CORS_ORIGIN` or leave it empty.
3. In cPanel → Setup Node.js App: Application root = this folder, **Application startup file = `app.js`**, Node 20+.
4. Run **NPM Install** for `server` (or in the terminal: `npm run install:server`).
5. Run migrations once: `npm run migrate`. Only new files (007, 008) are applied; nothing is dropped.
6. Restart the Node app and open your domain. Sign in with your username **or** email.

## Fresh installation
1. Create a MySQL/MariaDB database and user in cPanel.
2. Copy `server/.env.example` to `server/.env` and fill in DB and `JWT_SECRET` (32+ random characters).
3. `npm run install:server` → `npm run migrate` → `npm run create-user -- admin@shop.com 'StrongPass' super_admin admin`
4. Create the Node app as in step 3 above and restart.

## Rebuilding the app (only if you change the front-end code)
`npm run build:app` — outputs to `app/dist`, which the server serves automatically.

## Local server setup and login 404
Use Node 20.19+ or 22.12+ and your local MySQL/MariaDB database.
Keep your existing database and `server/.env`; run only unapplied migrations.

**Simplest: one local URL with the included compiled app**
1. Configure `server/.env` for your local database, with `PORT=8787`.
2. From the package root, run `npm run install:server`, then `npm run migrate`.
3. Run `npm start` and open `http://localhost:8787` (not port 3000).

**Editing the front-end on port 3000**
1. Keep `npm start` running from the package root (API on port 8787).
2. In another terminal, run `npm ci --prefix app`, then `npm run dev --prefix app`.
3. Open `http://localhost:3000`. Vite forwards `/api/*` to port 8787; the browser still uses one URL.
4. If your API uses another port, set `API_PROXY_TARGET=http://127.0.0.1:YOUR_PORT` in `app/.env.local`
   and restart the front-end. This setting is for local development only, never for production.

A POST to `/api/v1/auth/login` returning 404 on port 3000 indicates that the front-end is not forwarding
to the API, or the wrong app is running on that port. A stopped API instead produces a proxy connection error.
Check `http://localhost:8787/health` and restart Vite after replacing its configuration.

Dark mode with cyan is now the default for new browsers. Existing saved theme choices are retained;
select dark/cyan in the appearance controls to change an existing browser's choice.

## Database note
The schema uses TEXT columns with defaults, which MariaDB (the usual cPanel database) supports.
Stock MySQL 8.0 rejects that syntax in `001_schema.sql` for **fresh** installs; existing databases are unaffected.

## Hostinger (Node.js Web App from GitHub)

Settings:
- Framework preset: **Express** (or **Other**)
- Root directory: `./`
- Build command (Other preset only): `npm run build`
- Output directory: leave empty
- Entry file: `server/src/index.js`
- Node version: 20.x or 22.x
- Environment variables: `NODE_ENV=production`, `DB_HOST=localhost`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (32+ random characters), `SERVE_SPA=true`

The root `npm install` installs everything the server needs, and the built app (`app/dist`) is
included in the repository, so the Express preset works without a build step.
If the database or a setting is wrong, the site shows a "setup is not finished" page with the reason
instead of a 503.

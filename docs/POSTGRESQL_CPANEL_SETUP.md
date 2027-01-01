# cPanel PostgreSQL Setup & Migration Guide

This app supports **three server-side database modes** while keeping **Firebase Authentication** active for admin login across all modes:

- `DB_PROVIDER=firebase` — Default. Reads/writes CMS & CRM records in Firebase Firestore.
- `DB_PROVIDER=postgres` — Uses your cPanel **PostgreSQL** database via the Node.js `pg` driver.
- `DB_PROVIDER=mysql` — Preserves existing cPanel **MySQL / MariaDB** support via `mysql2`.

---

## 1. Create the Database & User in cPanel

1. Log in to **cPanel** → **PostgreSQL Databases**.
2. Create a database (for example, `cpaneluser_igdma_pg`). Note the exact prefixed name.
3. Create a PostgreSQL user with a strong password (for example, `cpaneluser_igdma_user`).
4. Under **Add User To Database**, select your new user and database and grant access.
5. Verify your host/port with your hosting provider (on standard cPanel shared hosting, this is usually `localhost` and port `5432` without SSL).

> **Security:** Never commit real passwords or connection URLs to Git. Keep them only in the server's `.env` file, which is git-ignored by `.gitignore` (`.env*`, `!.env.example`).

---

## 2. Configure `.env` on cPanel

On your cPanel server (inside `/home/igdmacom/repositories/igdma-website/.env`), set the PostgreSQL environment variables.

### Option A — Individual fields (recommended for cPanel)

```env
DB_PROVIDER=firebase
DB_HOST=localhost
DB_PORT=5432
DB_NAME=your_cpanel_pg_db_name
DB_USER=your_cpanel_pg_user
DB_PASS=your_cpanel_pg_password
DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=true
```

### Option B — Single connection URI (`DATABASE_URL`)

If your provider supplies a single URI, set `DATABASE_URL` instead (it takes priority over `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASS`):

```env
DB_PROVIDER=firebase
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=true
```

> Leave `DB_PROVIDER=firebase` until you finish Steps 3–5 and verify connectivity. That prevents any downtime on your live site.

> If your password contains special characters like `@`, `:`, `/`, `?`, or `#` in `DATABASE_URL`, URL-encode them (or use Option A, which requires no URL encoding).

---

## 3. Install Dependencies & Deploy

The `pg` Node.js driver (and `@types/pg`) are listed in `package.json`. When you deploy updates to cPanel:

- GitHub Actions runs `npm install --no-package-lock` and builds `dist/` on `ubuntu-latest`, uploads `dist/`, updates the server dependencies, and touches `tmp/restart.txt`.
- If installing manually on cPanel, activate your Node 24 virtualenv first and run `npm install --no-package-lock --legacy-peer-deps` before restarting the app via **Setup Node.js App** or `touch tmp/restart.txt`.

---

## 4. Create the PostgreSQL Schema (19 Tables)

The PostgreSQL schema lives at `server/db/schema.postgres.sql`. It is idempotent (`CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`) and requires no triggers or elevated PL/pgSQL privileges.

Choose **one** of these three methods:

### Method 1 — cPanel phpPgAdmin (no SSH needed)
1. Open **cPanel → phpPgAdmin**.
2. Select your PostgreSQL database.
3. Click **SQL** (or **Import**), upload or paste `server/db/schema.postgres.sql`, and execute.

### Method 2 — SSH / `psql`
```bash
psql -h localhost -p 5432 -U your_cpanel_pg_user -d your_cpanel_pg_db_name -f server/db/schema.postgres.sql
```

### Method 3 — Admin UI / Authenticated API
1. Ensure the Node app is running with your PostgreSQL credentials in `.env`.
2. Open `/admin/settings` → **cPanel PostgreSQL & MySQL backup / migration bridge** → choose **PostgreSQL**.
3. Click **Test connection**, then click **Initialize PostgreSQL tables**.
   *(Or call `POST /api/admin/db/init-schema?provider=postgres` with an authenticated admin Firebase Bearer token.)*

---

## 5. Safe Migration Procedure (Zero Data Loss)

No existing data in Firebase, MySQL, or PostgreSQL is ever dropped, deleted, or auto-migrated. Follow this staged cutover:

### Step A — Export a Backup First
- **From Firebase (current app):** Open `/admin/settings` → select **PostgreSQL** → click **Download PostgreSQL SQL dump** (creates an idempotent `.sql` file wrapped in `BEGIN; ... COMMIT;` using `ON CONFLICT ("id") DO UPDATE`).
- **From existing MySQL (if migrating from MySQL):** Run `mysqldump` to keep a full local backup before making any changes, or export data via the admin bridge.

### Step B — Stage & Verify While `DB_PROVIDER=firebase`
1. Import the schema and data into PostgreSQL using either:
   - phpPgAdmin / `psql` with the downloaded PostgreSQL SQL dump, **or**
   - Clicking **Mirror live data to PostgreSQL** in `/admin/settings` (runs `POST /api/admin/db/sync?provider=postgres` inside a transaction with safe upserts).
2. Confirm PostgreSQL row counts match your live data using **Admin → Connections Hub** or:
   ```bash
   GET /api/admin/db/tables?provider=postgres
   ```
   (with an admin Bearer token).

### Step C — Cut Over to PostgreSQL
1. Update `.env` on cPanel:
   ```env
   DB_PROVIDER=postgres
   ```
2. Restart the Node.js application (`touch tmp/restart.txt` or restart in **cPanel → Setup Node.js App**).
3. Verify the public health endpoint:
   ```bash
   curl https://igdma.com/api/health
   ```
   Expected response (`HTTP 200`):
   ```json
   {
     "ok": true,
     "status": "healthy",
     "dbProvider": "postgres",
     "dbEngine": "postgres",
     "dbConfigured": true,
     "dbConnected": true,
     "postgresConnected": true,
     "mysqlConnected": false
   }
   ```
   If PostgreSQL is unreachable while `DB_PROVIDER=postgres`, `/api/health` returns `HTTP 503` with `"status": "degraded"` and `"postgresConnected": false`.
4. Sign in to `/admin` (Firebase Authentication) and confirm posts, services, case studies, pages, leads, settings, and AI configuration load normally.

### Step D — Instant Rollback (If Needed)
Set `DB_PROVIDER=firebase` (or `DB_PROVIDER=mysql` if returning to MySQL) in cPanel `.env` and restart the app. Your previous database data remains untouched.

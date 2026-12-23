# DeadlineOS

A personal academic deadline manager. **Stage 1** connects one Gmail account, imports the last 20 days of
incoming mail into PostgreSQL, keeps it in sync, and shows it in a responsive dashboard. Deadline extraction,
reminders and notifications are not part of this stage.

## Requirements

- Node.js 22.12 or newer
- PostgreSQL 14 or newer (Docker is the easiest way to get one locally)
- A Google account, and a Google Cloud project for OAuth credentials

## Local setup

```bash
npm install
```

```bash
cp .env.example .env
```

Skip the copy if `.env` already exists. Fill it in:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | For the bundled container: `postgresql://deadlineos:deadlineos@localhost:55432/deadlineos` |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -base64 32` (a second, different value) |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | From Google Cloud, see below |
| `ALLOWED_EMAIL` | The one Google address allowed to sign in and connect |
| `APP_URL` | `http://localhost:3000` locally, your HTTPS origin in production |

Keep `TOKEN_ENCRYPTION_KEY` safe. If it changes or is lost, you must reconnect Gmail.

```bash
npm run db:up
```

```bash
npm run db:migrate
```

```bash
npm run db:generate
```

Run the web app and the worker in two terminals:

```bash
npm run dev
```

```bash
npm run worker
```

Open http://localhost:3000, sign in, then press **Connect Gmail**.

## Google Cloud configuration

1. **Create a project** at https://console.cloud.google.com (project picker → New project).
2. **Enable the Gmail API:** APIs & Services → Library → "Gmail API" → Enable.
3. **Configure the OAuth consent screen:** Google Auth Platform → Branding and Audience. Choose **External**,
   enter the app name and your contact email, and add your address under Test users.
4. **Add the scope:** Data Access → Add or remove scopes →
   `https://www.googleapis.com/auth/gmail.readonly`.
5. **Create credentials:** Clients → Create client → **Web application**.
6. **Add authorised redirect URIs** (both, for every environment you use):
   - `http://localhost:3000/api/auth/callback/google` (app sign-in)
   - `http://localhost:3000/api/gmail/callback` (Gmail connection)
   - In production, the same two paths on `https://your-domain`.
7. Copy the client ID and secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
8. Run the database migrations (above).

### Things that commonly go wrong

- **Access expires after 7 days.** While the consent screen's publishing status is *Testing*, Google expires
  refresh tokens after a week. For ongoing use, set it to **In production**. `gmail.readonly` is a restricted
  scope, so an unverified app shows a warning screen you click through; that is normal for a personal app.
- **College (Google Workspace) accounts** may block third-party apps. If Google says the app is blocked, your
  college administrator has to allow it. Forwarding college mail to a personal Gmail account is a fallback.
- **`redirect_uri_mismatch`:** the URI must match `APP_URL` exactly, including scheme and port.

## How synchronisation works

- **What is imported:** all incoming mail, including Updates, Forums and archived mail. Promotions, Social,
  spam, trash, sent, drafts and chats are left out. An email moved into one of those is removed here.
- **First run:** saves Gmail's `historyId`, then lists the last 20 days.
- **Afterwards:** `users.history.list` returns changes since that cursor. New mail is fetched; read state,
  trashing and deletion are applied. The cursor only advances once the whole batch succeeds.
- **Expired cursor:** the last 20 days are reconciled again.
- **Quota:** requests are paced under Gmail's per-user limit (about 80 full messages a minute), so a large
  first import takes several minutes. An interrupted import resumes where it stopped.
- **Concurrency:** a lock column in PostgreSQL is shared by **Sync Now** and the worker. A lock left by a
  crashed process expires after 5 minutes.
- Emails are keyed by (account, Gmail message ID), so repeats never create duplicates.
- Stored mail older than 20 days is kept. Attachment files are never downloaded.
- Opening an email here does not mark it read in Gmail (access is read-only).

## Deadline emails

The **Deadlines** page lists emails whose subject or text mentions a deadline, matched by the rules in
`src/services/deadlines/detect.ts`. No AI is used, so expect some misses and false hits. They are ordered by when they arrived.

Each is marked **red** (deadline finished), **green** (deadline remaining) or **grey** (no date found). The
date is read from the words near the deadline phrase, day first for numeric dates, and defaults to 11:59 pm.
Times use the server's zone, so on a VPS start PM2 with your own, for example `TZ=Asia/Kolkata`. After changing the rules, run `npm run reclassify`.

## Security notes

- Only `ALLOWED_EMAIL` can sign in or connect. Sessions are HTTP-only cookies.
- Refresh tokens are encrypted with AES-256-GCM. No Google token is sent to the browser.
- Email HTML is allow-list sanitised, then rendered in a sandboxed iframe that cannot run scripts.
  Remote images are blocked until you press **Load images**.
- Email bodies are stored unencrypted in PostgreSQL, so protect the database and its backups.

## API

All endpoints need a signed-in session. Errors look like `{ "error": { "code", "message" } }`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/gmail/status` | Connection and sync state |
| POST | `/api/gmail/connect` | Start Google consent |
| GET | `/api/gmail/callback` | OAuth redirect target |
| POST | `/api/gmail/disconnect` | Revoke and remove the credential |
| POST | `/api/gmail/sync` | Start a sync (202, or 409 if one is running) |
| GET | `/api/emails?page=&pageSize=&sender=&subject=` | List and search |
| GET | `/api/emails/[id]` | One email with attachment metadata |

## Tests

The tests use a `deadlineos_test` database in the bundled container, which they **wipe**, and a fake Gmail
client, so they never contact Google. Override the location with `TEST_DATABASE_URL`.

```bash
npm test
```

```bash
npm run typecheck
```

## Deploying to a Linux VPS

Review existing Nginx, PM2 and PostgreSQL setups on the server first; nothing here changes them for you.

1. Install Node 22+, PostgreSQL, Nginx and PM2 (`npm install -g pm2`).
2. Create a database role and a database owned by it.
3. Copy the project to the server, create `.env` (`chmod 600 .env`) with the production `APP_URL`, and add the
   production redirect URIs in Google Cloud.
4. Install, migrate and build (dev dependencies are needed for the build):

   ```bash
   npm ci && npm run db:generate && npm run db:migrate && npm run build
   ```

5. Start both processes. If port 3000 is taken, prefix with `PORT=3100` and update the Nginx file to match.

   ```bash
   pm2 start ecosystem.config.cjs && pm2 save && pm2 startup
   ```

6. Adapt `deploy/nginx.conf.example`, enable the site, then add HTTPS:

   ```bash
   sudo certbot --nginx -d your-domain
   ```

To update, pull the new code, repeat step 4, then run `pm2 restart ecosystem.config.cjs`.
Logs are JSON lines: `pm2 logs deadlineos-worker`.

## Layout

```
src/app/            pages and API routes
src/components/     UI
src/lib/            auth, Gmail API, database, encryption, utilities
src/services/       email parser, email queries, Gmail sync
src/workers/        five-minute sync process
prisma/             schema and migrations
```

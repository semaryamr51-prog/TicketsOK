# Tickets OK — Local Development Setup

The integrated M1–M5 project includes the Organizer and Attendee React/Vite apps and their shared Express/Mongoose API. For hosted environments use the [production configuration and release checklist](docs/DEPLOYMENT.md).

## Requirements

- Node.js 22 or newer, npm and Git. CI uses Node 22.
- A **development** MongoDB replica set with transaction support for running the API. Automated tests supply their own disposable database.
- VS Code or another editor.

## Install

If you use nvm, install and select Node 22 with `nvm install 22` and `nvm use 22`. Otherwise select Node 22 with your runtime manager. Verify the versions and install dependencies from the repository root.

```bash
node --version
npm --version
npm ci
```

`npm ci` installs the workspaces from the committed lockfile and replaces the local dependency tree.

## Local environment files (macOS/Linux terminal)

```bash
for app in server apps/organizer-web apps/attendee-web; do
  if [ ! -e "$app/.env" ]; then
    cp "$app/.env.example" "$app/.env"
  fi
done
```

The loop preserves existing files. Compare older files with the [backend](server/.env.example), [Organizer](apps/organizer-web/.env.example) and [Attendee](apps/attendee-web/.env.example) examples when adding missing settings.

1. Set `MONGODB_URI` in `server/.env` to the development database only. For an already initialized local replica set named `rs0`, an example is `mongodb://127.0.0.1:27017/tickets_ok_dev?replicaSet=rs0`. Confirm the actual replica-set name and a writable primary before creating data. A standalone MongoDB server cannot support the checkout transactions.
2. Generate a private `JWT_SECRET` with a secure password manager, using at least 32 random characters. Keep `JWT_EXPIRES_IN=2h` unless you need a different lifetime. For local QR signing, omit `QR_SECRET` to use the JWT key or set an independent random secret. A blank `QR_SECRET` disables signing.
3. Keep local `PORT=4000` and `NODE_ENV=development`. If changing ports, update `CORS_ORIGINS` on the API and `VITE_API_BASE_URL` in both apps. The Attendee login links to `VITE_ORGANIZER_APP_URL` and the Organizer login links to `VITE_ATTENDEE_APP_URL`. Restart Vite after changes.

Keep credentials out of Git, frontend variables, shell history, screenshots and logs.

## Persistent local Groq summaries

Set `SUMMARY_API_URL=https://api.groq.com/openai/v1/chat/completions` and `SUMMARY_MODEL=openai/gpt-oss-120b` in the private `server/.env` file. Enter a new, rotated `SUMMARY_API_KEY` directly in that file using a private editor. Leave all three empty if summaries are unnecessary. Preserve the database settings and confirm the development target before restarting the local API. The backend reads these values on startup without a temporary credential session.

With synthetic comments, open Attendee event details and select **Summarize comments**. An event with no comments skips the provider. See the [summary contract](server/src/modules/feedback-ai/README.md) for timeout and error behavior.

## Run locally

```bash
npm run dev
```

- Organizer app: `http://localhost:5173`
- Attendee app: `http://localhost:5174`
- Backend health: `http://localhost:4000/api/health`

Health returns HTTP 200 after initial database connection and model initialization. Check `GET /api/events` separately for a live database read. No-show reports are eligible once an event has started, subject to ownership, confirmed booking and check-in checks.

**Optional development seed** (run only against a development database):

```bash
npm run seed -w server
```

The seed script uses demonstration-only credentials defined in that script. Never run it on a production database.

## Operator-assisted password recovery

New registrations and recovered passwords use versioned scrypt hashes and retain the 8–128 character policy (JavaScript string length). Successful, unambiguous legacy bcrypt logins migrate automatically. Legacy inputs of 72 or more UTF-8 bytes require recovery because the stored bcrypt hash cannot safely identify the complete original password. Other legacy logins remain supported. Failed login responses give the same recovery guidance for unknown accounts and incorrect passwords.

An authorized operator with database access must independently verify the account owner's identity through a trusted channel before resetting a password. Knowledge of a truncated legacy password alone is insufficient. Verify that `server/.env` targets the intended database, then run:

```bash
npm run recover-password -w server
```

The command requires an interactive terminal, an explicit identity-verification confirmation, and matching new passwords entered without echo. It does not accept passwords as command-line arguments. It updates only the selected account's password hash and rejects concurrent changes. There is no public password-reset endpoint. Existing access tokens retain their configured expiry; recovery does not revoke them. Arrange an authorized operator and a trusted recovery contact before deploying this login restriction to existing users.

## Reverse proxies and rate limits

Leave the backend variable `TRUSTED_PROXIES` unset or empty for direct access. Behind a reverse proxy, set it to the comma-separated IP addresses or CIDRs of **only** the verified proxy hops. Use IPv4 notation for IPv4 networks. Invalid entries, hop counts, booleans and zero-length prefixes prevent startup.

Restrict backend ingress to the intended proxies. The public edge must replace client-supplied forwarded headers with verified values. Each subsequent trusted proxy must append its actual peer to `X-Forwarded-For`. Use bare client IPs without ports. Express checks the socket and then the chain from right to left, stopping at the first untrusted address. Confirm the actual provider topology and test separate client quotas through every ingress path before release.

Authentication, QR resolution and comment summaries each use an in-memory rate limiter. Multiple API instances need a shared rate-limit store to enforce a single quota across instances.

## Automated checks

```bash
npm test
npm run build
```

The recorded Node 22 baseline is **191 passing tests** and both production builds. Backend tests create disposable local MongoDB replica sets and ignore application database URIs. They cover authentication, proxy trust, booking transactions, concurrency, cancellation, check-in and feedback. Provider failures are tested with local stubs. The first test run may download a MongoDB binary. Previous physical scanning and live Groq browser checks were separate from `npm test`. Repeat them on the chosen staging hosts.

## Team development

- Backend-first work assignments: `docs/TEAM_START.md`.
- Follow the [Postman assignments](README.md#api-documentation). M1 documents authentication, M3 covers discovery, M4 covers bookings and check-in, and M5 covers feedback and AI. M2 documents events, ticket types and QR and consolidates the collection.
- Database design: `docs/database-schema/ERD.md`.
- Backend PRs target `integration`. Frontend PRs go through `frontend-integration` first. Follow the [review process](GITHUB_SETUP.md) before promoting a release to `main`.

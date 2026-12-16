# Tickets OK — Local Development Setup

This repository contains two separate React/Vite web applications and one shared Express/Mongoose backend. Use the currently approved branch and contracts; members implement backend modules before frontend work begins.

## Requirements

- Node.js 22 or newer, npm and Git.
- A **development** MongoDB Atlas database or local MongoDB replica set, with transaction support.
- VS Code or another editor.

## Install

From the repository root (the folder containing `package.json`):

```bash
node --version
npm --version
npm install
```

Use the committed `package-lock.json` to keep dependency versions consistent across team members.

## Local environment files (macOS/Linux terminal)

```bash
cp server/.env.example server/.env
cp apps/organizer-web/.env.example apps/organizer-web/.env
cp apps/attendee-web/.env.example apps/attendee-web/.env
```

Edit **only local** `server/.env` to set `MONGODB_URI`, `JWT_SECRET` and any necessary development configuration. To generate a strong random JWT secret locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Do not upload `.env`, secret keys, access tokens, private MongoDB URIs or production data to GitHub.

## Run locally

```bash
npm run dev
```

- Organizer app: `http://localhost:5173`
- Attendee app: `http://localhost:5174`
- Backend health: `http://localhost:4000/api/health`

The shared backend provides authentication, event management, discovery, booking, check-in, feedback and summaries. No-show reports are eligible once the event has started, subject to ownership, confirmed booking and check-in checks. Summaries require server-only `SUMMARY_API_URL`, `SUMMARY_API_KEY` and `SUMMARY_MODEL` configuration; see [feedback configuration](server/src/modules/feedback-ai/README.md).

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

Leave the backend variable `TRUSTED_PROXIES` unset or empty for direct access. Behind a reverse proxy, set it to the comma-separated IP addresses or CIDRs of **only** the trusted proxy hops. For example, `TRUSTED_PROXIES=192.0.2.10,2001:db8:1::/64` uses documentation addresses. Replace them with verified proxy addresses. Use IPv4 notation for IPv4 networks. Invalid entries, hop counts, booleans and zero-length prefixes prevent startup.

Restrict backend ingress to the intended proxies. The public edge must replace client-supplied forwarded headers with verified values. Each subsequent trusted proxy must append its actual peer to `X-Forwarded-For`. Use bare client IPs without ports. Express checks the socket and then the chain from right to left, stopping at the first untrusted address. Confirm the actual provider topology and test separate client quotas through every ingress path before release.

Authentication, QR resolution and comment summaries each use an in-memory rate limiter. Multiple API instances need a shared rate-limit store to enforce a single quota across instances.

## Automated checks

```bash
npm test
npm run build
```

Backend tests create disposable local MongoDB replica sets and ignore application database URIs. They cover authentication, booking transactions, concurrency, cancellation, check-in and feedback. Provider failures are tested with local stubs. Actual development credentials, live providers, browser workflows and deployment require separate verification. The first test run may download a MongoDB binary.

## Team development

- Backend-first work assignments: `docs/TEAM_START.md`.
- API documentation ownership: M1 documents Auth APIs, M2 documents Events/Ticket Types/QR and coordinates documentation, M3 documents Discovery APIs, M4 documents Booking/Check-in APIs, and M5 documents Feedback/AI APIs.
- Database design: `docs/database-schema/ERD.md`.
- Feature PRs target `integration`, with a reviewed final release merge into `main`.
- Actual existing M4 branch: `feature/m4-booking`.

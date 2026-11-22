# Tickets OK — Local Development Setup

This repository contains two separate React/Vite web applications and one shared Express/Mongoose backend. Use the currently approved branch and contracts; members implement backend modules before frontend work begins.

## Requirements

- Node.js 22 or newer, npm and Git.
- A **development** MongoDB Atlas database, with application credentials and appropriate network access.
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

## Run the current starter

```bash
npm run dev
```

- Organizer app: `http://localhost:5173`
- Attendee app: `http://localhost:5174`
- Backend health: `http://localhost:4000/api/health`

The starter contains M1 authentication and shared models. Other backend routers are placeholders until implemented by their owners; viewing a frontend shell does not mean the complete platform has been built.

**Optional development seed** (run only against a development database):

```bash
npm run seed -w server
```

The seed script uses demonstration-only credentials defined in that script. Never run it on a production database.

## Automated checks

```bash
npm test
npm run build
```

Current tests and builds are only starter checks. Registration/login should also be tested against MongoDB, and the final team must test concurrency, booking cancellation, mandatory manual check-in, QR bonus, event flags, AI summaries and public deployment after integration.

## Team development

- Backend-first work assignments: `docs/TEAM_START.md`.
- API definitions: `docs/api-contract/openapi.yaml` and `ENDPOINT-OWNERS.md`.
- Database design: `docs/database-schema/ERD.md`.
- Feature PRs target `integration`, with a reviewed final release merge into `main`.
- Actual existing M4 branch: `feature/m4-booking`.

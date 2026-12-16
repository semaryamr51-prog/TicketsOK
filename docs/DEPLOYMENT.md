# Tickets OK release checklist

**Pending provider selection.** Record the release commit, staging and production hosts, domain names, TLS termination, proxy chain, database, secret store, instance count, monitoring owner and rollback target before rollout. The local browser, physical QR and temporary Groq checks do not certify a hosted environment.

Use separate credentials and databases for each environment. Run write-based acceptance tests only against disposable staging data. Never run the demo seed on a production database.

## 1. Prepare the release

- [ ] Review the release diff and confirm the consolidated Postman collection or a reviewed link is available for submission. M2 coordinates coverage across M1–M5.
- [ ] Check [GitHub CI](../.github/workflows/ci.yml) on the proposed commit. It runs Node 22 on Ubuntu, installs the workspaces with `npm install`, runs the full suite and builds both apps. Inspect the actual result for this commit.
- [ ] For a clean release build, install Node 22 using the host's runtime selector or the [local setup instructions](../START_HERE.md#install). Run the commands below from the repository root with development dependencies available. Supply the public build settings in section 3 before building.

```bash
node --version
npm --version
npm ci
npm test
npm run build
```

The recorded Node 22 baseline is **191 tests** (134 backend, 33 Organizer, 24 Attendee). The first test run may need a MongoDB binary download. CI builds with local defaults are unsuitable for public hosting.

## 2. Configure the API host

Use the [backend production template](../server/.env.production.example) as a list of runtime settings. Replace example domains and supply secrets through the host's secret manager. The server reads process variables and `server/.env`. It does not automatically load `server/.env.production` or any example file.

| Backend variable | Required action |
| --- | --- |
| `NODE_ENV` | Set to `production` for the running API. |
| `PORT` | Use the host's injected numeric port or set the listener port. Default is `4000`. |
| `MONGODB_URI` | Required at startup. Supply a private connection string including the intended database. |
| `JWT_SECRET` | Required for HS256. Generate a unique random secret of at least 32 characters. The server rejects the `REPLACE_` prefix. |
| `JWT_EXPIRES_IN` | Token lifetime, default `2h`. Include a time unit. Remember Me changes browser storage only. |
| `QR_SECRET` | Use a separate, stable random secret for ticket signatures. Omission falls back to `JWT_SECRET`. An explicitly empty value breaks signing. |
| `CORS_ORIGINS` | Comma-separated exact HTTPS origins of both portals, including non-default ports where applicable. Omit paths and trailing slashes. The defaults are local only. |
| `SUMMARY_API_URL` | Full HTTPS chat completions URL for the approved provider. |
| `SUMMARY_API_KEY` | Private provider bearer credential. Keep it out of builds, logs and version control. |
| `SUMMARY_MODEL` | Model identifier enabled for the provider account. |
| `TRUSTED_PROXIES` | Empty for direct access. For reverse proxies, use only the verified proxy IPs or CIDRs described below. |

- [ ] **Database.** Provision a [transaction-capable MongoDB replica set](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/) with a writable primary. A standalone server cannot run checkout transactions. Use the provider's replica-set connection string or specify the seed hosts, database and actual `replicaSet` name. Verify TLS, network access, collection and index permissions, backups and restore procedures.
- [ ] **Signing.** Keep each signing key consistent across instances and restarts. Changing the JWT key invalidates sessions. Changing the effective QR key invalidates previously displayed QR payloads. Plan key rotation and rollback accordingly.
- [ ] **Permanent Groq configuration.** Set `SUMMARY_API_URL=https://api.groq.com/openai/v1/chat/completions` and `SUMMARY_MODEL=openai/gpt-oss-120b` on the API service. Store a new, rotated `SUMMARY_API_KEY` in its persistent secret store. Confirm outbound HTTPS access, model availability and approval to send comment text. Apply the settings to each API instance. Allow for the adapter's 15-second timeout. See the [summary contract](../server/src/modules/feedback-ai/README.md).
- [ ] **Startup.** Start a persistent Node service from the repository root with `npm start -w server`. For a separate runtime install use `npm ci --omit=dev --workspace=server` from the root. The API validates configuration, connects to MongoDB and initializes models before listening.

### Reverse proxies and quotas

- [ ] Determine each ingress path and the proxy source addresses seen by the API. Restrict origin access to intended proxies. Follow the [trust policy](../START_HERE.md#reverse-proxies-and-rate-limits) and [Express guidance](https://expressjs.com/en/guide/behind-proxies/). The public edge must replace untrusted forwarded headers, including host and protocol. Verify that each additional proxy appends its actual peer IP. Do not guess a hop count or trust a broad client network.
- [ ] In staging compare the `RateLimit` response header for clients A, B, A behind the actual ingress. Fresh login quotas should show 29, 29, 28 remaining. Changing a client-supplied forwarded address must not reset the quota. Check for proxy validation warnings.
- [ ] Confirm the per-IP limits of 30 login and registration attempts combined per 15 minutes, 300 QR resolutions per minute and 10 authenticated attendee summaries per minute. Counters are in memory per process. For a single quota across replicas, arrange a shared store before scaling out. No shared store is configured here.

## 3. Build and host the portals

[Vite embeds public values at build time](https://vite.dev/guide/env-and-mode). Set them in each build job or its ignored app-local `.env.production` file. Replace every `.example.invalid` origin. Rebuild after changes. Never expose API secrets through `VITE_*`.

| Portal and example | Build settings | Publish directory |
| --- | --- | --- |
| [Attendee](../apps/attendee-web/.env.production.example) | `VITE_API_BASE_URL` and `VITE_ORGANIZER_APP_URL` | `apps/attendee-web/dist` |
| [Organizer](../apps/organizer-web/.env.production.example) | `VITE_API_BASE_URL` and `VITE_ATTENDEE_APP_URL` | `apps/organizer-web/dist` |

- [ ] If the portals build on separate hosts, install from the workspace root with `npm ci`. Use `npm run build -w apps/attendee-web` or `npm run build -w apps/organizer-web` for the relevant site. Keep `apps/shared` available in both builds.
- [ ] Use the same HTTPS API origin **without** `/api` for both apps. Each portal link points to the other portal's HTTPS root. Host each app at its own origin root. Serve the built assets and `/favicon.ico` over HTTPS.
- [ ] Configure Attendee history fallback to `/index.html` with HTTP 200 on direct navigation to `/events`, `/events/:eventId`, `/events/:eventId/checkout`, `/bookings`, `/bookings/:bookingId` and `/tickets`. Serve existing files first and exclude API requests and missing assets from the fallback. Organizer uses hash routes such as `/#/events` and `/#/scan`.
- [ ] Allow both portal origins through the API's CORS policy. Verify browser preflights for `Authorization`, JSON, POST and PATCH. An unrelated origin should receive no access grant. Keep authenticated responses and personalized QR and summary requests out of shared caches.

## 4. Verify staging with synthetic data

- [ ] Register and sign in as both roles, test portal links, refresh, Remember Me, logout, role rejection and event ownership. Inspect browser network targets for localhost or unexpected hosts.
- [ ] Create and edit an event and ticket type. Discover it, complete simulated checkout and reload booking details. Check persisted timestamps and individual tickets. Verify a last-seat race issues one ticket and cancellation restores inventory exactly once. Confirm cancelled events reject sales.
- [ ] Test **Mark as Used** and QR check-in on separate tickets. Open an issued Attendee ticket on one device and **Scan QR** on a second device signed in as its organizer. Use [HTTPS and camera permission](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). Expect success only after backend confirmation. Hold the QR still, remove it and present it again. Expect one scan while stationary and **Already Used** on return. Check camera denial and manual entry.
- [ ] Test ratings, comments and both reporting directions. Request a summary for an empty event, post three synthetic comments and click **Summarize comments**. Verify a single HTTP 200 response with the correct event ID, count and rendered text. Check isolation from another event and invalidation after another comment. Verify that a missing provider returns 503 for nonempty input and a provider failure returns 502 in an isolated test.

## 5. Production smoke checks and rollback

- [ ] Before promotion retain the previous API release, both static builds and corresponding configuration versions. Confirm database compatibility and name the operator who can roll back.
- [ ] After an approved rollout, use read-only probes. Expect `GET /api/health` to return HTTP 200 with `status: "ok"` and `project: "tickets-ok"`. This static liveness check does not query MongoDB or Groq. Verify `GET /api/events` returns 200 with an `items` array and unauthenticated `GET /api/bookings/my` returns 401.
- [ ] Check both HTTPS roots, portal links, favicon responses, deep-link refreshes and browser CORS behavior. Monitor availability, response latency, 5xx and 429 rates, database failures, summary timeouts and QR check-in errors. Redact authorization headers, ticket codes in paths, QR payloads, credentials and comment text from telemetry.
- [ ] If checks fail, pause promotion or route traffic back to the previous compatible API, configuration and portal builds. Recheck health, database reads and both portals. Preserve booking data and investigate failed transactions before retrying. Escalate data recovery separately.

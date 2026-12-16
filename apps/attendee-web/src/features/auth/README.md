# Auth UI (Member 1)

The shared `AuthApp` uses the real backend for registration, login and session verification. This portal requires the attendee role. Set `VITE_API_BASE_URL` and `VITE_ORGANIZER_APP_URL` at build time for the API and the organizer portal link.

JWTs use `sessionStorage` by default and `localStorage` with Remember Me. Logout clears both. Both stores are accessible to page scripts. Review session hardening before public deployment and keep signing keys on the backend.

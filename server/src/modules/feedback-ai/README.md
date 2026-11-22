# Ratings, Comments, Flags and AI Backend — M5

Phase 1 owner: **M5**, branch `feature/m5-feedback-ai`.

Implement GET/POST event ratings, GET/POST event comments, `POST /api/flags`, and event-specific comment AI summaries. Preserve the canonical `Rating`, `Comment`, `Flag`, `Event`, `Booking` and `Ticket` models and their enum values.

Attendees may report `cancelled_without_notice` or `misrepresented_event`; these are reports, not automatically verified facts. Organizer `no_show` reports require event ownership, a non-cancelled event, completion/grace eligibility, a genuine non-cancelled booking, and no used Ticket across *any* active booking for that attendee at the event. Because Event has only `startsAt`, agree the grace threshold with M1 before implementation.

AI summaries use only comments from the requested event; handle no-comments and provider failures and keep secrets server-side. In Phase 2 export reusable views for both apps, to be mounted by M2/M3.

The existing router is a placeholder until implemented. API details: `docs/api-contract/openapi.yaml`.

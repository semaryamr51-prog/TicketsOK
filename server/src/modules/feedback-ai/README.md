# Ratings, comments, flags and summaries

Public `GET /api/events/:eventId/ratings` and `GET /api/events/:eventId/comments` return `{ items: [...] }` for an existing event. The matching POST routes require an attendee. Ratings accept an integer `score` from 1 to 5, with one rating per attendee and event; duplicates return 409. Comments accept trimmed `text` of 1–2000 characters. Both store the authenticated attendee reference.

Rating and comment operations use `service.js` with validation and serialization in `rules.js`. Lists have stable oldest-first ordering. Unique database indexes enforce the rating limit even for simultaneous requests. Duplicate ratings return `CONFLICT`.

`POST /api/flags` accepts `eventId`, `reportedUserId`, optional `bookingId`, `direction`, `reason`, and `details` of at most 1200 trimmed characters. Attendees must provide a nonempty explanation when reporting the event organizer for `cancelled_without_notice` or `misrepresented_event`; these remain allegations. Organizer no-show explanations are optional; omitted or blank explanations are stored as an empty string. A supplied booking must belong to the reporter and event.

Only the event owner can submit `organizer_to_attendee` / `no_show`. The event must remain published and its `startsAt` instant must have been reached. The reported attendee must have confirmed bookings for that event, and none of their tickets across those bookings may be used or have a recorded check-in timestamp. A supplied booking must be among those confirmed bookings. Eligibility checks and report creation run in a transaction coordinated with check-in, checkout and cancellation.

`GET /api/events/:eventId/comments/summary` requires an attendee and is limited to ten requests per minute per IP. Only that event's stored comments are sent to the configured service. No comments returns `summary: ""`, `commentCount: 0`, and `provider: "none"` without calling a provider.

Configure these server-only variables for summaries:

| Variable | Meaning |
| --- | --- |
| `SUMMARY_API_URL` | Full HTTPS chat-completion endpoint; HTTP can be used for local testing |
| `SUMMARY_API_KEY` | Provider bearer credential |
| `SUMMARY_MODEL` | Provider model identifier |

The adapter sends `{ model, messages }` and expects `choices[0].message.content` as nonempty text. Requests time out after 15 seconds. Missing configuration or serialized comment input exceeding 100,000 characters returns 503; provider/network failures and malformed responses return 502. Error responses do not include provider responses or credentials. Summaries identify the configured model in `provider`.

Groq can be used through the same adapter by setting `SUMMARY_API_URL=https://api.groq.com/openai/v1/chat/completions`, `SUMMARY_API_KEY` to a server-only Groq credential, and `SUMMARY_MODEL` to an available model identifier. No provider, credential or model is selected implicitly. The prompt treats comments as untrusted data and requests recurring themes without inventing facts. All selected event comments are included within the input limit; oversized input is rejected rather than silently truncated. There is no separate Groq route or client configuration.

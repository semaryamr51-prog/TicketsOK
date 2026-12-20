# Ratings, Comments, Organizer Flags and AI UI — M5

M3 mounts M5's `EventFeedback` on Event Details. Attendees can rate and comment on the event or report its organizer for cancellation without notice or misrepresentation.

**Summarize comments** explicitly requests the selected event's stored comments. A successful comment submission clears any outdated result, including the no-comments state. Another request requires another click. Failed submissions preserve the previous result. Keep provider credentials in the [backend configuration](../../../../../server/src/modules/feedback-ai/README.md).

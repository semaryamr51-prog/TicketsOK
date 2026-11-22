# Organizer No-show Flag UI — M5

Phase 2 component owner: **M5**, branch `feature/m5-feedback-ai`. M2 mounts the exported component in the Organizer attendee/booking screen.

Use M5's flagging API for eligible event attendees. M5's backend verifies that the organizer owns an uncancelled event, the completion/grace threshold has passed, a real non-cancelled booking exists, and none of the attendee's tickets in any active booking for that event were checked in. Surface the server's eligibility and permission errors; do not claim a flag succeeded before confirmation.

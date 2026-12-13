# Organizer No-show Flag UI — M5

Owner: **M5**. M2 mounts it in each confirmed booking card of the Bookings and check-in screen.

## How it is mounted

M2's `FlagAttendeeSlot.jsx` already loads `./FlagAttendee.jsx` automatically when the file exists, so no change in M2's code is needed. M2 passes:

| Prop | Meaning |
|---|---|
| `eventId` | The event being managed |
| `bookingId` | The confirmed booking on this card |
| `attendeeId` | The attendee to flag |
| `attendeeName` | Shown in the confirmation text |
| `eventStartsAt` | Passed by M2; not used for any decision |
| `onFlagged` | Optional callback with the saved flag |

The widget shows "Flag as no-show", then a confirmation with an optional explanation (max 1200 characters), and sends `POST /api/flags` with `direction: organizer_to_attendee` and `reason: no_show`.

## Who decides eligibility

Only the backend. The widget does not check the clock or tickets itself. It shows success only after the server saves the flag, and explains each refusal: not started or cancelled event, checked-in ticket, no confirmed booking, and wrong organizer (403).

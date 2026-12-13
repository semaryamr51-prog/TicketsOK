# M2 manual test: real QR and check-in flow

Run this with the real API, MongoDB and an M4-issued ticket. Use two browser windows (or two devices) so the attendee QR can be scanned by the organizer camera. Camera access works on http://localhost or on HTTPS only.

Setup: `npm run seed -w server`, start the API, start both apps. Demo accounts: organizer@example.test and attendee@example.test (password from the seed script).

| # | Steps | Expected |
|---|---|---|
| 1 | Organizer: create an event with a ticket type of capacity 5. Reload the page. | The event and ticket type are still there. |
| 2 | Attendee: book 2 tickets. Open My Bookings and show the ticket QR. | One QR per ticket, two different codes. |
| 3 | Organizer: open the event bookings. | The booking shows 2 tickets, both Not used. |
| 4 | Organizer: scan ticket 1 with the camera. | Result "Checked in". The bookings list shows ticket 1 as Used after refresh. |
| 5 | Scan ticket 1 again. | "Already used". Nothing else changes. |
| 6 | Click Mark as Used on ticket 2 (no QR). | "Checked in". Ticket 2 is Used. |
| 7 | Click Mark as Used on ticket 2 from a second tab that still shows the old state. | "Already used". |
| 8 | Attendee: book 1 more ticket, then cancel that booking. Show the QR of the cancelled ticket. | The QR is not shown, with the message that the ticket can no longer be used. |
| 9 | Organizer: paste the payload of the cancelled ticket into the paste box. | Rejected, never "Checked in". |
| 10 | Sign in as a second organizer and scan or paste a ticket of the first organizer. | "belongs to an event you do not manage". |
| 11 | Edit a QR payload by one character and paste it. | "Invalid or tampered QR code". |
| 12 | Organizer: cancel the event. Scan any unused ticket. | Rejected because the event is cancelled. The attendee QR also shows as unavailable. |
| 13 | Camera permission: deny the prompt, then use the paste box. | A clear message, and paste still works. |
| 14 | Open the scanner over plain http on a phone (not localhost). | A message that the camera needs HTTPS, and paste still works. |
| 15 | Ticket types: lower the capacity below the booked count. | Server message "Capacity cannot be lower than tickets already allocated". |

Record the date, browser, device and result for each row and keep screenshots for the discussion.

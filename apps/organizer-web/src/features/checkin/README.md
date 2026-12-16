# Organizer Booking List, Manual Check-in and QR Scanner — M2 UI

M2 displays bookings and attendees from M4's `GET /api/organizer/events/:eventId/bookings`. Choose **Mark as Used** on an individual ticket for mandatory manual check-in.

For QR check-in, open **Scan QR**, select an event if needed, choose **Start camera** and grant permission. Use HTTPS on public devices. A signed payload can also be pasted manually. The scanner calls `POST /api/qr/resolve` before submitting the resolved ticket code to the same `POST /api/tickets/check-in` endpoint as manual check-in.

The preview shows **Checking ticket...** during verification. **Check-in Successful!** appears for about three seconds only after the API confirms the ticket is used. A stationary QR produces one scan. A new QR can be scanned without restarting the camera. Remove and re-present the first QR to verify **Already Used**. See the [staging checks](../../../../../docs/DEPLOYMENT.md).

export function checkInErrorMessage(error) {
  switch (error?.code) {
    case 'TICKET_ALREADY_USED':
      return 'Already used. This ticket was checked in before or is no longer valid.';
    case 'TICKET_NOT_FOUND':
      return 'Ticket not found.';
    case 'BOOKING_NOT_ELIGIBLE':
      return 'The booking is cancelled or not confirmed.';
    case 'EVENT_NOT_AVAILABLE':
      return 'The event is cancelled, so tickets cannot be checked in.';
    case 'FORBIDDEN':
      return 'This ticket belongs to an event you do not manage.';
    case 'INVALID_QR':
      return 'Invalid or tampered QR code.';
    default:
      return error?.message || 'Check-in failed. Try again.';
  }
}

export function checkInTone(error) {
  return error?.code === 'TICKET_ALREADY_USED' ? 'warning' : 'error';
}

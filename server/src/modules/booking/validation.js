
const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export function validateBookingInput(data) {
  const issues = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['Request body must be an object'];
  }

  if (
    typeof data.eventId !== 'string' ||
    !OBJECT_ID_REGEX.test(data.eventId)
  ) {
    issues.push('eventId must be a valid MongoDB ObjectId');
  }

  if (
    typeof data.ticketTypeId !== 'string' ||
    !OBJECT_ID_REGEX.test(data.ticketTypeId)
  ) {
    issues.push('ticketTypeId must be a valid MongoDB ObjectId');
  }

  if (
    !Number.isInteger(data.quantity) ||
    data.quantity < 1 ||
    data.quantity > 20
  ) {
    issues.push('quantity must be an integer between 1 and 20');
  }

  if (data.simulatedCheckoutAccepted !== true) {
    issues.push('simulatedCheckoutAccepted must be true');
  }

  return issues;
}

export function validateCheckInInput(data) {
  const issues = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['Request body must be an object'];
  }

  if (
    typeof data.ticketCode !== 'string' ||
    data.ticketCode.trim().length === 0
  ) {
    issues.push('ticketCode must be a non-empty string');
  }

  return issues;
}

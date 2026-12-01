import { AppError } from '../../shared/errors.js';

export function assertNoShowEligible(event, { now = Date.now() } = {}) {
  if (event.status !== 'published' || now < event.startsAt.getTime()) {
    throw new AppError(409, 'NO_SHOW_NOT_ELIGIBLE', 'Event is cancelled or has not started');
  }
}

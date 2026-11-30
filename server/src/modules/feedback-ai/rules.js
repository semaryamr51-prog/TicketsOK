export function isObjectId(value) {
  return typeof value === 'string' && /^[a-fA-F0-9]{24}$/.test(value);
}

export function validateRatingInput(body) {
  const issues = [];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => key !== 'score')) return ['Invalid rating fields'];
  const score = body.score;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5) {
    issues.push('score must be a whole number from 1 to 5');
  }
  return issues;
}

export function validateCommentInput(body) {
  const issues = [];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => key !== 'text')) return ['Invalid comment fields'];
  const text = body.text;
  if (typeof text !== 'string' || !text.trim()) issues.push('text is required');
  else if (text.trim().length > 2000) issues.push('text must be at most 2000 characters');
  return issues;
}

export function serializeRating(doc) {
  return {
    id: String(doc._id),
    eventId: String(doc.eventId),
    attendeeId: String(doc.attendeeId),
    score: doc.score,
    createdAt: doc.createdAt,
  };
}

export function serializeComment(doc) {
  return {
    id: String(doc._id),
    eventId: String(doc.eventId),
    attendeeId: String(doc.attendeeId),
    text: doc.text,
    createdAt: doc.createdAt,
  };
}

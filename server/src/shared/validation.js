export function normalizeEmail(input) {
  return typeof input === 'string' ? input.trim().toLowerCase() : '';
}
export function validatePassword(password) {
  return typeof password !== 'string' || password.length < 8 || password.length > 128
    ? ['password must be 8-128 characters'] : [];
}
export function validateRegistration(data) {
  const issues = [];
  if (typeof data?.fullName !== 'string' || data.fullName.trim().length < 2 || data.fullName.trim().length > 80) issues.push('fullName must be 2-80 characters');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(data?.email))) issues.push('email is invalid');
  issues.push(...validatePassword(data?.password));
  if (!['organizer', 'attendee'].includes(data?.role)) issues.push('role must be organizer or attendee');
  return issues;
}
export function validateLogin(data) {
  const issues = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(data?.email))) issues.push('email is invalid');
  if (typeof data?.password !== 'string' || !data.password) issues.push('password is required');
  return issues;
}

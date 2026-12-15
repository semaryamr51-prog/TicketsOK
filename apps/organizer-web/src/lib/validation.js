import { egpToPiasters, fromLocalInput } from './format.js';

export const CATEGORIES = ['Music', 'Sports', 'Arts & Theater', 'Conferences', 'Festivals', 'Film', 'Technology', 'Food & Drink', 'Other'];

export const EVENT_LIMITS = { title: 140, description: 5000, category: 60, venue: 240 };

const MAX_PRICE_PIASTERS = 100000000;
const MAX_CAPACITY = 100000;

function isHttpUrl(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateEventForm(values, { checkStart = true, now = new Date() } = {}) {
  const errors = {};
  const labels = { title: 'Title', description: 'Description', category: 'Category', venue: 'Venue' };
  for (const key of Object.keys(labels)) {
    const text = String(values[key] ?? '').trim();
    if (!text) errors[key] = `${labels[key]} is required.`;
    else if (text.length > EVENT_LIMITS[key]) errors[key] = `${labels[key]} must be at most ${EVENT_LIMITS[key]} characters.`;
  }
  if (checkStart) {
    const iso = fromLocalInput(values.startsLocal);
    if (!iso) errors.startsLocal = 'Choose a date and time.';
    else if (new Date(iso) <= now) errors.startsLocal = 'The start must be in the future.';
  }
  const url = String(values.imageUrl ?? '').trim();
  if (!url) errors.imageUrl = 'Image URL is required.';
  else if (url.length > 2048 || !isHttpUrl(url)) errors.imageUrl = 'Enter a valid http or https URL.';
  return errors;
}

export function validateTicketTypeForm(values, { soldCount = 0 } = {}) {
  const errors = {};
  const name = String(values.name ?? '').trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 80) errors.name = 'Name must be at most 80 characters.';

  const price = egpToPiasters(values.price);
  if (price === null) errors.price = 'Enter a price such as 250 or 99.50 (0 for free).';
  else if (price > MAX_PRICE_PIASTERS) errors.price = 'Price is too high.';

  const rawCapacity = String(values.capacity ?? '').trim();
  const capacity = /^\d+$/.test(rawCapacity) ? Number(rawCapacity) : null;
  if (capacity === null || capacity > MAX_CAPACITY) errors.capacity = `Capacity must be a whole number from 0 to ${MAX_CAPACITY}.`;
  else if (capacity < soldCount) errors.capacity = `Capacity cannot be below the ${soldCount} tickets already allocated.`;

  return { errors, value: { name, pricePiasters: price, capacity } };
}

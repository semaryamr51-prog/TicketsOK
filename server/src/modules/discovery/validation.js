import { AppError } from "../../shared/errors.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_TEXT_LENGTH = 100;

function badRequest(message, details = []) {
  return new AppError(400, "VALIDATION_ERROR", message, details);
}

export function parseEventId(value) {
  if (typeof value !== "string" || !OBJECT_ID_REGEX.test(value)) {
    throw badRequest("Invalid request data", [
      "eventId must be a 24-character hex id",
    ]);
  }
  return value;
}
function readTextParam(query, name) {
  const value = query[name];
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw badRequest("Invalid request data", [
      `${name} must be a single text value`,
    ]);
  }
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  if (trimmed.length > MAX_TEXT_LENGTH) {
    throw badRequest("Invalid request data", [
      `${name} must be at most ${MAX_TEXT_LENGTH} characters`,
    ]);
  }
  return trimmed;
}
function parseDateRange(dateText) {
  const match = DATE_REGEX.exec(dateText);
  if (!match)
    throw badRequest("Invalid request data", ["date must use YYYY-MM-DD"]);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(Date.UTC(year, month - 1, day));
  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    throw badRequest("Invalid request data", [
      "date is not a real calendar date",
    ]);
  }

  const end = new Date(Date.UTC(year, month - 1, day + 1));
  return { start, end };
}
export function parseListQuery(query) {
  if (Object.keys(query).some((key) => /^(search|category|date)\[/.test(key))) {
    throw badRequest('Invalid request data', ['filters must be single text values']);
  }
  const filters = {};
  const search = readTextParam(query, "search");
  const category = readTextParam(query, "category");
  const date = readTextParam(query, "date");
  if (search) filters.search = search;
  if (category) filters.category = category;
  if (date) filters.dateRange = parseDateRange(date);
  return filters;
}

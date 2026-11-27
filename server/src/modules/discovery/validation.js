import { AppError } from "server/src/shared/errors.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_TEXT_LENGTH = 100;
const DISPLAY_TIMEZONE = process.env.DISPLAY_TIMEZONE || "Africa/Cairo";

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

// Returns a trimmed string, or undefined if the param is missing/blank.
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

// Offset (ms) of `timeZone` from UTC at the given instant.
function zoneOffsetMs(utcMs, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const localAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return localAsUtc - Math.floor(utcMs / 1000) * 1000;
}

// UTC instant of local midnight for the given calendar day (day may overflow, e.g. 32 = next month).
function localMidnightToUtc(year, month, day, timeZone) {
  const guess = Date.UTC(year, month - 1, day);
  const firstPass = guess - zoneOffsetMs(guess, timeZone);
  return guess - zoneOffsetMs(firstPass, timeZone);
}

function parseDateRange(dateText) {
  const match = DATE_REGEX.exec(dateText);
  if (!match)
    throw badRequest("Invalid request data", ["date must use YYYY-MM-DD"]);
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];

  // Reject impossible dates such as 2027-02-30.
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw badRequest("Invalid request data", [
      "date is not a real calendar date",
    ]);
  }

  return {
    start: new Date(localMidnightToUtc(year, month, day, DISPLAY_TIMEZONE)),
    end: new Date(localMidnightToUtc(year, month, day + 1, DISPLAY_TIMEZONE)),
  };
}

// Turns req.query into a clean filters object: { search?, category?, dateRange? }
export function parseListQuery(query) {
  const filters = {};
  const search = readTextParam(query, "search");
  const category = readTextParam(query, "category");
  const date = readTextParam(query, "date");
  if (search) filters.search = search;
  if (category) filters.category = category;
  if (date) filters.dateRange = parseDateRange(date);
  return filters;
}

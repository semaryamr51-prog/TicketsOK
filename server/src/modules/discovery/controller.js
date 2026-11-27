import { AppError, asyncHandler } from "server/src/shared/errors.js";
import { parseEventId, parseListQuery } from "./validation.js";
import { getEventById, listEvents } from "./service.js";

export const getEvents = asyncHandler(async (req, res) => {
  const filters = parseListQuery(req.query);
  const items = await listEvents(filters);
  res.json({ items });
});

export const getEvent = asyncHandler(async (req, res) => {
  const eventId = parseEventId(req.params.eventId);
  const event = await getEventById(eventId);
  if (!event) throw new AppError(404, "NOT_FOUND", "Event not found");
  res.json(event);
});

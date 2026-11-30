import { Router } from "express";
import { getEvent, getEvents } from "./controller.js";

export const discoveryRouter = Router();

// Public, read-only. app.js mounts this at /api.
discoveryRouter.get("/events", getEvents);
discoveryRouter.get("/events/:eventId", getEvent);

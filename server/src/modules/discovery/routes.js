import { Router } from "express";
import { getEvent, getEvents } from "./controller.js";

const router = Router();

// Public, read-only. Mounted by M1 at /api/events.
router.get("/", getEvents);
router.get("/:eventId", getEvent);

export default router;

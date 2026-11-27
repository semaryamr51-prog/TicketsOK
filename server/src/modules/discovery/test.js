// Run with: node --test server/src/modules/discovery/discovery.test.js
// Needs a running MongoDB. Set MONGODB_URI_TEST (the name must contain "test").
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import { Event, TicketType } from "../../models/index.js";
import { errorHandler, notFound } from "server/src/shared/errors.js";
import discoveryRouter from "./routes.js";

const TEST_URI =
  process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/tickets_ok_test";
const organizerId = new mongoose.Types.ObjectId();

let server;
let baseUrl;
let ids = {};

async function get(path) {
  const response = await fetch(`${baseUrl}${path}`);
  return { status: response.status, body: await response.json() };
}

const titles = (body) => body.items.map((e) => e.title);

function eventData(overrides) {
  return {
    organizerId,
    description: "Test event",
    venue: "Cairo Hall",
    imageUrl: "https://example.com/event.jpg",
    ...overrides,
  };
}

before(async () => {
  if (!/test/i.test(TEST_URI))
    throw new Error('MONGODB_URI_TEST must contain "test" (it gets wiped).');
  await mongoose.connect(TEST_URI);
  await Promise.all([Event.deleteMany({}), TicketType.deleteMany({})]);

  const e1 = await Event.create(
    eventData({
      title: "Cairo Tech Meetup",
      description: "Technology talks",
      category: "Technology",
      startsAt: new Date("2027-02-01T18:00:00Z"),
    }),
  );
  const e2 = await Event.create(
    eventData({
      title: "Alexandria Jazz Night",
      description: "Smooth evening",
      category: "Music",
      startsAt: new Date("2027-02-01T20:00:00Z"),
    }),
  );
  // 22:30 UTC = 00:30 on 2027-02-02 in Cairo (UTC+2 in winter).
  const e4 = await Event.create(
    eventData({
      title: "Late Night Tech Show",
      category: "Technology",
      startsAt: new Date("2027-02-01T22:30:00Z"),
    }),
  );
  const e3 = await Event.create(
    eventData({
      title: "Tech Conference",
      category: "Technology",
      startsAt: new Date("2027-03-10T09:00:00Z"),
      status: "cancelled",
      cancelledAt: new Date("2027-03-01T10:00:00Z"),
    }),
  );
  ids = {
    e1: String(e1._id),
    e2: String(e2._id),
    e3: String(e3._id),
    e4: String(e4._id),
  };

  await TicketType.create([
    {
      eventId: e1._id,
      name: "VIP",
      pricePiasters: 60000,
      capacity: 10,
      soldCount: 10,
    },
    {
      eventId: e1._id,
      name: "General",
      pricePiasters: 25000,
      capacity: 80,
      soldCount: 2,
    },
  ]);

  const app = express();
  app.use(express.json());
  app.use("/api/events", discoveryRouter);
  app.use(notFound);
  app.use(errorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await Promise.all([Event.deleteMany({}), TicketType.deleteMany({})]);
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

describe("GET /api/events", () => {
  it("lists all events sorted by start time and shows cancelled status", async () => {
    const { status, body } = await get("/api/events");
    assert.equal(status, 200);
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Alexandria Jazz Night",
      "Late Night Tech Show",
      "Tech Conference",
    ]);
    assert.equal(body.items[3].status, "cancelled");
    assert.ok(body.items[3].cancelledAt);
  });

  it("search is case-insensitive", async () => {
    const { body } = await get("/api/events?search=TECH");
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Late Night Tech Show",
      "Tech Conference",
    ]);
  });

  it("search also matches the description", async () => {
    const { body } = await get("/api/events?search=smooth");
    assert.deepEqual(titles(body), ["Alexandria Jazz Night"]);
  });

  it("search treats regex characters as plain text", async () => {
    const { status, body } = await get(
      "/api/events?search=" + encodeURIComponent("(tech"),
    );
    assert.equal(status, 200);
    assert.equal(body.items.length, 0);
  });

  it("filters by category (case-insensitive exact match)", async () => {
    const { body } = await get("/api/events?category=technology");
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Late Night Tech Show",
      "Tech Conference",
    ]);
    const partial = await get("/api/events?category=Tech");
    assert.equal(partial.body.items.length, 0);
  });

  it("filters by date using the Cairo day, not the UTC day", async () => {
    const day1 = await get("/api/events?date=2027-02-01");
    assert.deepEqual(titles(day1.body), [
      "Cairo Tech Meetup",
      "Alexandria Jazz Night",
    ]);
    const day2 = await get("/api/events?date=2027-02-02");
    assert.deepEqual(titles(day2.body), ["Late Night Tech Show"]);
  });

  it("combines search, category and date filters", async () => {
    const a = await get("/api/events?search=tech&date=2027-02-01");
    assert.deepEqual(titles(a.body), ["Cairo Tech Meetup"]);
    const b = await get("/api/events?category=Music&date=2027-02-01");
    assert.deepEqual(titles(b.body), ["Alexandria Jazz Night"]);
    const c = await get(
      "/api/events?search=tech&category=Technology&date=2027-03-10",
    );
    assert.deepEqual(titles(c.body), ["Tech Conference"]);
    const none = await get("/api/events?category=Music&date=2027-03-10");
    assert.equal(none.body.items.length, 0);
  });

  it("ignores blank filters", async () => {
    const { body } = await get("/api/events?search=&category=%20&date=");
    assert.equal(body.items.length, 4);
  });

  it("includes linked ticket types with advisory availability", async () => {
    const { body } = await get("/api/events?search=meetup");
    const types = body.items[0].ticketTypes;
    assert.deepEqual(
      types.map((t) => t.name),
      ["General", "VIP"],
    ); // cheapest first
    assert.equal(types[0].pricePiasters, 25000);
    assert.equal(types[0].capacity, 80);
    assert.equal(types[0].available, 78);
    assert.equal(types[1].available, 0);
    const jazz = await get("/api/events?search=jazz");
    assert.deepEqual(jazz.body.items[0].ticketTypes, []);
  });

  it("returns 400 for malformed filters", async () => {
    for (const path of [
      "/api/events?date=abc",
      "/api/events?date=2027-02-30",
      "/api/events?date=01-02-2027",
      "/api/events?search=a&search=b",
      "/api/events?category[x]=1",
      `/api/events?search=${"a".repeat(101)}`,
    ]) {
      const { status, body } = await get(path);
      assert.equal(status, 400, path);
      assert.equal(body.error.code, "VALIDATION_ERROR");
    }
  });
});

describe("GET /api/events/:eventId", () => {
  it("returns event details with ticket types", async () => {
    const { status, body } = await get(`/api/events/${ids.e1}`);
    assert.equal(status, 200);
    assert.equal(body.id, ids.e1);
    assert.equal(body.title, "Cairo Tech Meetup");
    assert.equal(body.startsAt, "2027-02-01T18:00:00.000Z");
    assert.equal(body.ticketTypes.length, 2);
    const general = body.ticketTypes.find((t) => t.name === "General");
    assert.equal(general.eventId, ids.e1);
    assert.equal(general.pricePiasters, 25000);
    assert.equal(general.capacity, 80);
    assert.equal(general.soldCount, 2);
    assert.equal(general.available, 78);
  });

  it("still shows a cancelled event, marked as cancelled", async () => {
    const { status, body } = await get(`/api/events/${ids.e3}`);
    assert.equal(status, 200);
    assert.equal(body.status, "cancelled");
  });

  it("returns 400 for a malformed id", async () => {
    const { status, body } = await get("/api/events/not-an-id");
    assert.equal(status, 400);
    assert.equal(body.error.code, "VALIDATION_ERROR");
  });

  it("returns 404 for an unknown id", async () => {
    const { status, body } = await get("/api/events/68ae00000000000000000999");
    assert.equal(status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  });
});

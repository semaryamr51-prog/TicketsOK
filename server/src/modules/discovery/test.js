// Run from the server/ folder with:
//   NODE_ENV=test MONGODB_URI_TEST=mongodb://127.0.0.1:27017/tickets_ok_test npm test
// (Windows PowerShell: $env:NODE_ENV="test"; $env:MONGODB_URI_TEST="mongodb://127.0.0.1:27017/tickets_ok_test"; npm test)
// Needs a running MongoDB. Refuses to run unless NODE_ENV=test and the database
// name is tickets_ok_test or ends with _test / -test.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import { Event, TicketType } from "../src/models/index.js";
import { errorHandler, notFound } from "../src/shared/errors.js";
import { discoveryRouter } from "../src/modules/discovery/router.js";

const TEST_URI =
  process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/tickets_ok_test";
const organizerId = new mongoose.Types.ObjectId();

let server;
let baseUrl;
let ids = {};

function isSafeTestDbName(name) {
  return (
    name === "tickets_ok_test" ||
    name.endsWith("_test") ||
    name.endsWith("-test")
  );
}

// Deletes only the records created by this suite.
async function cleanupSuiteData() {
  const events = await Event.find({ organizerId }, { _id: 1 }).lean();
  const eventIds = events.map((e) => e._id);
  await TicketType.deleteMany({ eventId: { $in: eventIds } });
  await Event.deleteMany({ organizerId });
}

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
    status: "published",
    ...overrides,
  };
}

before(async () => {
  if (process.env.NODE_ENV !== "test")
    throw new Error("Refusing to run: NODE_ENV must be 'test'.");

  await mongoose.connect(TEST_URI);
  const dbName = mongoose.connection.name;
  if (!isSafeTestDbName(dbName)) {
    await mongoose.disconnect();
    throw new Error(
      `Refusing to run: database "${dbName}" is not a test database (must end with _test or -test).`,
    );
  }
  await cleanupSuiteData();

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
  // Just after UTC midnight: belongs to the UTC day 2027-02-02.
  const e4 = await Event.create(
    eventData({
      title: "Late Night Tech Show",
      category: "Technology",
      startsAt: new Date("2027-02-02T00:30:00Z"),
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
  app.use("/api", discoveryRouter);
  app.use(notFound);
  app.use(errorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (
    mongoose.connection.readyState === 1 &&
    isSafeTestDbName(mongoose.connection.name)
  ) {
    await cleanupSuiteData();
  }
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

describe("GET /api/events", () => {
  it("lists only published events sorted by start time", async () => {
    const { status, body } = await get("/api/events");
    assert.equal(status, 200);
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Alexandria Jazz Night",
      "Late Night Tech Show",
    ]);
    assert.ok(body.items.every((e) => e.status === "published"));
  });

  it("search is case-insensitive", async () => {
    const { body } = await get("/api/events?search=TECH");
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Late Night Tech Show",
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

  it("filters by category (exact match)", async () => {
    const { body } = await get("/api/events?category=Technology");
    assert.deepEqual(titles(body), [
      "Cairo Tech Meetup",
      "Late Night Tech Show",
    ]);
    const partial = await get("/api/events?category=Tech");
    assert.equal(partial.body.items.length, 0);
  });

  it("filters by date using the UTC day", async () => {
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
      "/api/events?search=tech&category=Technology&date=2027-02-02",
    );
    assert.deepEqual(titles(c.body), ["Late Night Tech Show"]);
    const none = await get("/api/events?category=Music&date=2027-03-10");
    assert.equal(none.body.items.length, 0);
  });

  it("ignores blank filters", async () => {
    const { body } = await get("/api/events?search=&category=%20&date=");
    assert.equal(body.items.length, 3);
  });

  it("includes linked ticket types", async () => {
    const { body } = await get("/api/events?search=meetup");
    const types = body.items[0].ticketTypes;
    assert.deepEqual(
      types.map((t) => t.name),
      ["General", "VIP"],
    ); // cheapest first
    assert.equal(types[0].pricePiasters, 25000);
    assert.equal(types[0].capacity, 80);
    assert.equal(types[0].soldCount, 2);
    assert.equal(types[1].soldCount, 10);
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
    assert.equal(body.status, "published");
    assert.equal(body.startsAt, "2027-02-01T18:00:00.000Z");
    assert.equal(body.ticketTypes.length, 2);
    const general = body.ticketTypes.find((t) => t.name === "General");
    assert.ok(general.id);
    assert.equal(general.eventId, ids.e1);
    assert.equal(general.pricePiasters, 25000);
    assert.equal(general.capacity, 80);
    assert.equal(general.soldCount, 2);
  });

  it("still shows a cancelled event, marked as cancelled", async () => {
    const { status, body } = await get(`/api/events/${ids.e3}`);
    assert.equal(status, 200);
    assert.equal(body.status, "cancelled");
    assert.ok(body.cancelledAt);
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

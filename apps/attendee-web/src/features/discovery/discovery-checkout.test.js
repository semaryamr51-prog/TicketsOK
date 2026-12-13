import { test, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const memoryStore = new Map();
const storageStub = {
  getItem: (k) => (memoryStore.has(k) ? memoryStore.get(k) : null),
  setItem: (k, v) => memoryStore.set(k, String(v)),
  removeItem: (k) => memoryStore.delete(k),
  clear: () => memoryStore.clear(),
};
globalThis.localStorage ??= storageStub;
globalThis.sessionStorage ??= storageStub;
globalThis.window ??= globalThis;

let apiRequest;
let ApiError;
let buildEventsPath;
let extractEvents;
let extractEvent;
let normalizeEvent;
let normalizeTicketType;
let formatPrice;
const realFetch = globalThis.fetch;

before(async () => {
  ({ apiRequest, ApiError } = await import("../../../../shared/api.js"));
  ({
    buildEventsPath,
    extractEvents,
    extractEvent,
    normalizeEvent,
    normalizeTicketType,
    formatPrice,
  } = await import("./eventUtils.js"));
});

function jsonResponse(status, payload) {
  const text = JSON.stringify(payload);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: {
      get: (h) =>
        h.toLowerCase() === "content-type" ? "application/json" : null,
    },
    json: async () => JSON.parse(text),
    text: async () => text,
  };
}

function readBody(init) {
  if (!init || init.body == null) return undefined;
  return typeof init.body === "string" ? JSON.parse(init.body) : init.body;
}

function readAuthHeader(init) {
  return new Headers(init?.headers || {}).get("authorization");
}

const EVENT_ID = "68ae00000000000000000001";
const GA_ID = "68ad00000000000000000001";
const VIP_ID = "68ad00000000000000000002";
const TOKEN = "test-access-token";

const rawEvent = {
  id: EVENT_ID,
  title: "Cairo Jazz Night",
  category: "music",
  venue: "Cairo Opera House",
  startsAt: "2026-12-20T18:00:00.000Z",
  status: "PUBLISHED",
  ticketTypes: [
    {
      id: GA_ID,
      name: "General Admission",
      pricePiasters: 25000,
      capacity: 200,
      soldCount: 42,
    },
    {
      id: VIP_ID,
      name: "VIP",
      pricePiasters: 60000,
      capacity: 50,
      soldCount: 50,
    },
  ],
};

function authRequest(path, options = {}) {
  return apiRequest(path, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${TOKEN}` },
  });
}

function createRouterNavigate() {
  const history = [];
  const navigate = (to) => {
    history.push(to);
  };
  return { navigate, history };
}

async function submitCheckout({ event, ticket, quantity, navigate }) {
  const data = await authRequest("/api/bookings", {
    method: "POST",
    body: {
      eventId: event.id,
      ticketTypeId: ticket.id,
      quantity,
      simulatedCheckoutAccepted: true,
    },
  });
  const booking = data?.booking ?? data;
  const bookingId = booking?.id ?? booking?.bookingId ?? booking?._id;
  if (!bookingId)
    throw new Error("Booking was created but no booking ID was returned.");
  navigate(`/bookings/${encodeURIComponent(bookingId)}`);
  return data;
}

let calls;

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("buildEventsPath combines search, category and date and omits empty or 'all' values", () => {
  const path = buildEventsPath({
    search: " jazz night ",
    category: "music",
    date: "2026-12-20",
  });
  const url = new URL(path, "http://localhost");
  assert.equal(url.pathname, "/api/events");
  assert.equal(url.searchParams.get("search"), "jazz night");
  assert.equal(url.searchParams.get("category"), "music");
  assert.equal(url.searchParams.get("date"), "2026-12-20");

  assert.equal(buildEventsPath({}), "/api/events");
  assert.equal(buildEventsPath(), "/api/events");
  assert.equal(
    buildEventsPath({ search: "   ", category: "all", date: "" }),
    "/api/events",
  );
  assert.equal(
    buildEventsPath({ category: "all", date: "2026-12-20" }),
    "/api/events?date=2026-12-20",
  );
});

test("discovery request sends combined query params and an empty result list is handled", async () => {
  globalThis.fetch = async (input, init) => {
    const u = new URL(
      typeof input === "string" ? input : input.url,
      "http://localhost",
    );
    calls.push({ url: u, method: (init?.method || "GET").toUpperCase() });
    return jsonResponse(200, { items: [] });
  };

  const path = buildEventsPath({
    search: "jazz night",
    category: "music",
    date: "2026-12-20",
  });
  const data = await apiRequest(path);
  const events = extractEvents(data);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url.pathname, "/api/events");
  assert.equal(calls[0].url.searchParams.get("search"), "jazz night");
  assert.equal(calls[0].url.searchParams.get("category"), "music");
  assert.equal(calls[0].url.searchParams.get("date"), "2026-12-20");
  assert.ok(Array.isArray(events));
  assert.equal(events.length, 0);
});

test("normalizeTicketType maps remaining as Math.max(0, capacity - soldCount) and purchasable flag", () => {
  const available = normalizeTicketType({
    id: GA_ID,
    name: "General Admission",
    pricePiasters: 25000,
    capacity: 200,
    soldCount: 42,
  });
  assert.equal(available.remaining, 158);
  assert.equal(available.purchasable, true);

  const soldOut = normalizeTicketType({
    id: VIP_ID,
    name: "VIP",
    pricePiasters: 60000,
    capacity: 50,
    soldCount: 50,
  });
  assert.equal(soldOut.remaining, 0);
  assert.equal(soldOut.purchasable, false);

  const oversold = normalizeTicketType({
    id: "x",
    name: "Oversold",
    pricePiasters: 100,
    capacity: 10,
    soldCount: 12,
  });
  assert.equal(oversold.remaining, 0);
  assert.equal(oversold.purchasable, false);

  const unknown = normalizeTicketType({
    id: "y",
    name: "Unknown",
    pricePiasters: 100,
  });
  assert.equal(unknown.remaining, null);
  assert.equal(unknown.purchasable, false);

  const noPrice = normalizeTicketType({
    id: "z",
    name: "No price",
    capacity: 10,
    soldCount: 1,
  });
  assert.equal(noPrice.pricePiasters, null);
  assert.equal(noPrice.purchasable, false);
});

test("normalizeEvent reads ticketTypes and derives fromPricePiasters in piasters", () => {
  const event = normalizeEvent(rawEvent);
  assert.equal(event.id, EVENT_ID);
  assert.equal(event.venue, "Cairo Opera House");
  assert.equal(event.tickets.length, 2);
  assert.deepEqual(
    event.tickets.map((t) => t.id),
    [GA_ID, VIP_ID],
  );
  assert.equal(event.fromPricePiasters, 25000);
  assert.equal(event.tickets.find((t) => t.id === GA_ID).purchasable, true);
  assert.equal(event.tickets.find((t) => t.id === VIP_ID).purchasable, false);

  const empty = normalizeEvent({ id: "e2", title: "No tickets" });
  assert.equal(empty.tickets.length, 0);
  assert.equal(empty.fromPricePiasters, null);
});

test("extractEvents and extractEvent accept API response shapes", () => {
  const listed = extractEvents({ items: [rawEvent] });
  assert.equal(listed.length, 1);
  assert.equal(listed[0].tickets[0].remaining, 158);

  assert.equal(extractEvents([rawEvent]).length, 1);
  assert.equal(extractEvents({}).length, 0);

  const single = extractEvent(rawEvent);
  assert.equal(single.id, EVENT_ID);
  assert.equal(extractEvent({ event: rawEvent }).tickets.length, 2);
});

test("formatPrice renders EGP from pricePiasters", () => {
  assert.equal(formatPrice(25000), "250.00 EGP");
  assert.equal(formatPrice(60000), "600.00 EGP");
  assert.equal(formatPrice(0), "0.00 EGP");
  assert.equal(formatPrice(null), "Price unavailable");
  assert.equal(formatPrice(undefined), "Price unavailable");
  assert.equal(formatPrice(""), "Price unavailable");
});

test("event details request loads the event and maps ticketTypes", async () => {
  globalThis.fetch = async (input, init) => {
    const u = new URL(
      typeof input === "string" ? input : input.url,
      "http://localhost",
    );
    calls.push({ url: u, method: (init?.method || "GET").toUpperCase() });
    return jsonResponse(200, rawEvent);
  };

  const data = await apiRequest(`/api/events/${encodeURIComponent(EVENT_ID)}`);
  const event = extractEvent(data);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url.pathname, `/api/events/${EVENT_ID}`);
  assert.equal(event.id, EVENT_ID);
  assert.equal(
    event.tickets.some((t) => t.purchasable),
    true,
  );
});

test("authenticated POST /api/bookings sends the exact payload and navigates to /bookings/:bookingId", async () => {
  const quantity = 3;
  const bookingId = "68af00000000000000000001";
  const event = normalizeEvent(rawEvent);
  const ticket = event.tickets.find((t) => t.id === GA_ID);
  const router = createRouterNavigate();

  globalThis.fetch = async (input, init) => {
    const u = new URL(
      typeof input === "string" ? input : input.url,
      "http://localhost",
    );
    const body = readBody(init);
    calls.push({
      url: u,
      method: (init?.method || "GET").toUpperCase(),
      body,
      auth: readAuthHeader(init),
    });
    return jsonResponse(201, {
      booking: {
        id: bookingId,
        eventId: body.eventId,
        ticketTypeId: body.ticketTypeId,
        status: "CONFIRMED",
        quantity: body.quantity,
        totalPiasters: ticket.pricePiasters * body.quantity,
      },
      tickets: Array.from({ length: body.quantity }, (_, i) => ({
        id: `68b0000000000000000000${i}1`,
        bookingId,
        code: `TK-${bookingId.slice(-4)}-${i + 1}`,
      })),
    });
  };

  const result = await submitCheckout({
    event,
    ticket,
    quantity,
    navigate: router.navigate,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url.pathname, "/api/bookings");
  assert.equal(calls[0].auth, `Bearer ${TOKEN}`);
  assert.deepEqual(calls[0].body, {
    eventId: EVENT_ID,
    ticketTypeId: GA_ID,
    quantity,
    simulatedCheckoutAccepted: true,
  });

  assert.equal(result.booking.status, "CONFIRMED");
  assert.equal(result.booking.totalPiasters, 25000 * quantity);
  assert.equal(formatPrice(result.booking.totalPiasters), "750.00 EGP");
  assert.equal(result.tickets.length, quantity);
  assert.equal(new Set(result.tickets.map((t) => t.code)).size, quantity);
  assert.equal(new Set(result.tickets.map((t) => t.id)).size, quantity);
  assert.ok(result.tickets.every((t) => t.bookingId === bookingId));

  assert.deepEqual(router.history, [`/bookings/${bookingId}`]);
  assert.ok(!router.history[0].startsWith("#"));
});

test("409 out-of-stock rejects with ApiError, never navigates and never yields a confirmation", async () => {
  const event = normalizeEvent(rawEvent);
  const ticket = event.tickets.find((t) => t.id === GA_ID);
  const router = createRouterNavigate();

  globalThis.fetch = async () =>
    jsonResponse(409, {
      error: { code: "SOLD_OUT", message: "Not enough tickets available." },
    });

  let confirmed = null;
  await assert.rejects(
    async () => {
      confirmed = await submitCheckout({
        event,
        ticket,
        quantity: 1,
        navigate: router.navigate,
      });
    },
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status ?? err.statusCode, 409);
      assert.equal(err.code ?? err.error?.code, "SOLD_OUT");
      assert.equal(err.message, "Not enough tickets available.");
      return true;
    },
  );
  assert.equal(confirmed, null);
  assert.deepEqual(router.history, []);
});

test("concurrent last-ticket race: exactly one booking confirmed, the other rejected with 409 ApiError", async () => {
  let remaining = 1;
  let nextId = 1;
  const event = normalizeEvent(rawEvent);
  const ticket = event.tickets.find((t) => t.id === GA_ID);
  const router = createRouterNavigate();

  globalThis.fetch = async (input, init) => {
    const body = readBody(init);
    await new Promise((r) => setImmediate(r));
    if (remaining < body.quantity) {
      return jsonResponse(409, {
        error: { code: "SOLD_OUT", message: "Event is sold out." },
      });
    }
    remaining -= body.quantity;
    const id = `68af0000000000000000000${nextId++}`;
    return jsonResponse(201, {
      booking: {
        id,
        eventId: body.eventId,
        ticketTypeId: body.ticketTypeId,
        status: "CONFIRMED",
        quantity: body.quantity,
      },
      tickets: [
        { id: `${id}-t1`, bookingId: id, code: `TK-${id.slice(-4)}-1` },
      ],
    });
  };

  const results = await Promise.allSettled([
    submitCheckout({ event, ticket, quantity: 1, navigate: router.navigate }),
    submitCheckout({ event, ticket, quantity: 1, navigate: router.navigate }),
  ]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(fulfilled[0].value.booking.status, "CONFIRMED");
  assert.ok(rejected[0].reason instanceof ApiError);
  assert.equal(rejected[0].reason.status ?? rejected[0].reason.statusCode, 409);
  assert.equal(remaining, 0);
  assert.deepEqual(router.history, [
    `/bookings/${fulfilled[0].value.booking.id}`,
  ]);
});

test("M3Routes defines /events index, /events/:eventId and /events/:eventId/checkout", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("./M3Routes.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /<Route\s+index\s/);
  assert.match(source, /path=["']:eventId["']/);
  assert.match(source, /path=["']:eventId\/checkout["']/);
  assert.ok(!source.includes("useHashRoute"));
});

test("TicketCheckout navigates with React Router paths and posts to /api/bookings", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("../booking/TicketCheckout.jsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("useNavigate"));
  assert.ok(
    source.includes("navigate(`/bookings/${encodeURIComponent(bookingId)}`)"),
  );
  assert.ok(source.includes("'/api/bookings'"));
  assert.ok(source.includes("simulatedCheckoutAccepted: true"));
  assert.ok(!source.includes("useHashRoute"));
  assert.ok(!source.includes("location.hash"));
});

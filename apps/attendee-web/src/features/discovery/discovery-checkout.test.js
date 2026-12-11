import { test, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

// ---- Browser-global stubs (shared api.js may read storage / window) ----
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
const realFetch = globalThis.fetch;

before(async () => {
  ({ apiRequest, ApiError } = await import("../../../shared/api.js"));
});

// ---- Helpers ----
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

function buildEventsPath({ search, category, date } = {}) {
  const params = new URLSearchParams();
  if (search?.trim()) params.set("search", search.trim());
  if (category) params.set("category", category);
  if (date) params.set("date", date);
  const qs = params.toString();
  return qs ? `/api/events?${qs}` : "/api/events";
}

function readBody(init) {
  if (!init || init.body == null) return undefined;
  return typeof init.body === "string" ? JSON.parse(init.body) : init.body;
}

const EVENT_ID = "68ae00000000000000000001";
let calls;

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

// ---- (a) Combined search + category + date query construction & empty results ----
test("(a) builds combined search+category+date query and handles empty results", async () => {
  const filters = {
    search: " jazz night ",
    category: "music",
    date: "2026-12-20",
  };
  const path = buildEventsPath(filters);

  const url = new URL(path, "http://localhost");
  assert.equal(url.pathname, "/api/events");
  assert.equal(url.searchParams.get("search"), "jazz night");
  assert.equal(url.searchParams.get("category"), "music");
  assert.equal(url.searchParams.get("date"), "2026-12-20");

  assert.equal(buildEventsPath({}), "/api/events");
  assert.equal(
    buildEventsPath({ search: "   ", category: "", date: "" }),
    "/api/events",
  );

  globalThis.fetch = async (input, init) => {
    const u = new URL(
      typeof input === "string" ? input : input.url,
      "http://localhost",
    );
    calls.push({ url: u, method: (init?.method || "GET").toUpperCase() });
    return jsonResponse(200, { items: [] });
  };

  const result = await apiRequest(path);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url.pathname, "/api/events");
  assert.equal(calls[0].url.searchParams.get("search"), "jazz night");
  assert.equal(calls[0].url.searchParams.get("category"), "music");
  assert.equal(calls[0].url.searchParams.get("date"), "2026-12-20");
  assert.ok(Array.isArray(result.items));
  assert.equal(result.items.length, 0);
});

// ---- (b) Valid simulated checkout ----
test("(b) POST /api/bookings with simulatedCheckoutAccepted returns confirmed booking and N unique tickets", async () => {
  const quantity = 3;
  const bookingId = "68af00000000000000000001";

  globalThis.fetch = async (input, init) => {
    const u = new URL(
      typeof input === "string" ? input : input.url,
      "http://localhost",
    );
    const body = readBody(init);
    calls.push({ url: u, method: (init?.method || "GET").toUpperCase(), body });

    return jsonResponse(201, {
      booking: {
        id: bookingId,
        eventId: body.eventId,
        status: "CONFIRMED",
        quantity: body.quantity,
        totalPiasters: 25000 * body.quantity,
      },
      tickets: Array.from({ length: body.quantity }, (_, i) => ({
        id: `68b0000000000000000000${i}1`,
        bookingId,
        code: `TK-${bookingId.slice(-4)}-${i + 1}`,
      })),
    });
  };

  const result = await apiRequest("/api/bookings", {
    method: "POST",
    body: { eventId: EVENT_ID, quantity, simulatedCheckoutAccepted: true },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url.pathname, "/api/bookings");
  assert.equal(calls[0].body.simulatedCheckoutAccepted, true);
  assert.equal(calls[0].body.eventId, EVENT_ID);

  assert.equal(result.booking.status, "CONFIRMED");
  assert.equal(result.booking.id, bookingId);
  assert.equal(result.tickets.length, quantity);
  assert.equal(new Set(result.tickets.map((t) => t.code)).size, quantity);
  assert.equal(new Set(result.tickets.map((t) => t.id)).size, quantity);
  assert.ok(result.tickets.every((t) => t.bookingId === bookingId));

  assert.equal(`#/bookings/${result.booking.id}`, `#/bookings/${bookingId}`);
});

// ---- (c) 409 sold-out / last-ticket race ----
test("(c) 409 sold-out rejects with ApiError and never yields a confirmation", async () => {
  globalThis.fetch = async () =>
    jsonResponse(409, {
      error: { code: "SOLD_OUT", message: "Not enough tickets available." },
    });

  let confirmed = null;
  await assert.rejects(
    async () => {
      confirmed = await apiRequest("/api/bookings", {
        method: "POST",
        body: {
          eventId: EVENT_ID,
          quantity: 1,
          simulatedCheckoutAccepted: true,
        },
      });
    },
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status ?? err.statusCode, 409);
      assert.equal(err.code ?? err.error?.code, "SOLD_OUT");
      return true;
    },
  );
  assert.equal(confirmed, null);
});

test("(c) concurrent last-ticket race: exactly one confirmed, the other rejected with 409 ApiError", async () => {
  let remaining = 1;
  let nextId = 1;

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
        status: "CONFIRMED",
        quantity: body.quantity,
      },
      tickets: [
        { id: `${id}-t1`, bookingId: id, code: `TK-${id.slice(-4)}-1` },
      ],
    });
  };

  const attempt = () =>
    apiRequest("/api/bookings", {
      method: "POST",
      body: { eventId: EVENT_ID, quantity: 1, simulatedCheckoutAccepted: true },
    });

  const results = await Promise.allSettled([attempt(), attempt()]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(fulfilled[0].value.booking.status, "CONFIRMED");
  assert.ok(rejected[0].reason instanceof ApiError);
  assert.equal(rejected[0].reason.status ?? rejected[0].reason.statusCode, 409);
  assert.equal(remaining, 0);
});

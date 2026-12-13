export function matchM4Route(hash) {
  const path = hash.replace(/^#/, "").split("?")[0].replace(/\/+$/, "") || "/";
  if (path === "/bookings") return { name: "bookings" };
  if (path === "/tickets") return { name: "tickets" };
  const match = path.match(/^\/bookings\/([^/]+)$/);
  if (match) return { name: "booking", bookingId: decodeURIComponent(match[1]) };
  return null;
}
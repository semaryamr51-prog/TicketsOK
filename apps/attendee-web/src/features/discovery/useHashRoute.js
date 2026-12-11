import { useEffect, useState } from "react";

export function getHash() {
  return window.location.hash || "#/";
}

export function useHashRoute() {
  const [hash, setHash] = useState(getHash());
  useEffect(() => {
    const onChange = () => setHash(getHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

export function navigate(hash) {
  window.location.hash = hash;
}

/**
 * Returns { name: 'discover' | 'details' | 'checkout', eventId? } for M3 routes, or null.
 */
export function matchM3Route(hash) {
  const path = hash.replace(/^#/, "").split("?")[0].replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/events") return { name: "discover" };
  let m = path.match(/^\/events\/([^/]+)\/checkout$/);
  if (m) return { name: "checkout", eventId: decodeURIComponent(m[1]) };
  m = path.match(/^\/events\/([^/]+)$/);
  if (m) return { name: "details", eventId: decodeURIComponent(m[1]) };
  return null;
}

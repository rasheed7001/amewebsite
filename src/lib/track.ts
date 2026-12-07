"use client";

import type { EventType, TrackPayload } from "./events";

/**
 * First-party, anonymous analytics. A random visitor id (localStorage) and
 * session id (sessionStorage) let us count unique visitors and funnels; no
 * names, phone numbers or IP addresses are recorded.
 */

const VISITOR_KEY = "ame-vid";
const SESSION_KEY = "ame-sid";
const UTM_KEY = "ame-utm";

function id() {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getOrSet(storage: Storage, key: string, make: () => string) {
  try {
    let v = storage.getItem(key);
    if (!v) {
      v = make();
      storage.setItem(key, v);
    }
    return v;
  } catch {
    return "anon";
  }
}

/** UTM tags from the landing URL, remembered for the whole session. */
function sessionUtm(): TrackPayload["utm"] {
  try {
    const saved = sessionStorage.getItem(UTM_KEY);
    if (saved) return JSON.parse(saved);
    const q = new URLSearchParams(location.search);
    const utm = {
      source: q.get("utm_source") ?? undefined,
      medium: q.get("utm_medium") ?? undefined,
      campaign: q.get("utm_campaign") ?? undefined,
    };
    sessionStorage.setItem(UTM_KEY, JSON.stringify(utm));
    return utm;
  } catch {
    return undefined;
  }
}

/** The external site the visitor arrived from, recorded once per session. */
function sessionReferrer() {
  try {
    if (sessionStorage.getItem("ame-ref-sent")) return undefined;
    sessionStorage.setItem("ame-ref-sent", "1");
    if (!document.referrer) return undefined;
    const host = new URL(document.referrer).host;
    return host === location.host ? undefined : host;
  } catch {
    return undefined;
  }
}

export function track(type: EventType, extra: { target?: string; value?: number } = {}) {
  if (typeof window === "undefined") return;
  if (navigator.webdriver && !location.search.includes("track=1")) return; // skip bots/automation
  const payload: TrackPayload = {
    type,
    path: location.pathname,
    visitor: getOrSet(localStorage, VISITOR_KEY, id),
    session: getOrSet(sessionStorage, SESSION_KEY, id),
    utm: sessionUtm(),
    ...(type === "page_view" ? { referrer: sessionReferrer() } : {}),
    ...extra,
  };
  const body = JSON.stringify(payload);
  if (navigator.sendBeacon?.(`/api/track`, new Blob([body], { type: "application/json" }))) return;
  fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(
    () => {},
  );
}

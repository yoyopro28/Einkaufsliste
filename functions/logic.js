import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const randomToken = () => randomBytes(32).toString("base64url");
export const digest = value => createHash("sha256").update(value).digest("base64url");
export function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  return timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
}
export const validVerifier = v => typeof v === "string" && /^[A-Za-z0-9._~-]{43,128}$/.test(v);
export const validChallenge = v => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
export const tokenFormat = v => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
export const validId = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
export function signRequest(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return data + "." + createHmac("sha256", secret).update("authorize:" + data).digest("base64url");
}
export function readRequest(ticket, secret, now = Date.now()) {
  if (typeof ticket !== "string" || ticket.length > 8192) throw Error("Invalid request");
  const parts = ticket.split(".");
  if (parts.length !== 2) throw Error("Invalid request");
  const [data, signature] = parts;
  const expected = createHmac("sha256", secret).update("authorize:" + data).digest("base64url");
  if (!equal(signature, expected)) throw Error("Invalid request");
  const p = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  if (!Number.isFinite(p.exp) || p.exp <= now) throw Error("Expired request");
  return p;
}
export function normalizeItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 30) throw Error("Expected 1–30 items");
  const out = new Map();
  for (const raw of items) {
    if (typeof raw !== "string") throw Error("Invalid item");
    const text = raw.trim().replace(/\s+/gu, " ");
    if (!text || text.length > 200) throw Error("Item must have 1–200 characters");
    const key = itemKey(text);
    if (!out.has(key)) out.set(key, text);
  }
  return [...out.values()];
}
export const itemKey = text => String(text ?? "").trim().replace(/\s+/gu, " ").normalize("NFC").toLocaleLowerCase("de-DE");
export function entryFor(text, user, todo = false, now = Date.now()) {
  return {
    uid: user.uid, email: user.email, name: user.displayName || user.email,
    text, date: new Intl.DateTimeFormat("de-DE", {
      dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin"
    }).format(now), createdAt: now, ...(todo ? { done: false } : {})
  };
}

import type { NextFunction, Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";

const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

type Certs = Record<string, string>;

let cached: { certs: Certs; expiresAt: number } | null = null;

/** Google's public signing keys for Firebase ID tokens, cached as long as Google allows. */
async function googleCerts(): Promise<Certs> {
  if (cached && cached.expiresAt > Date.now()) return cached.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Could not load Google signing keys (${res.status})`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") || "")?.[1] || 300);
  cached = { certs: (await res.json()) as Certs, expiresAt: Date.now() + maxAge * 1000 };
  return cached.certs;
}

const client = new OAuth2Client();

/** Returns the user's uid, or null if the token is not a valid Firebase token for this project. */
export async function verifyFirebaseToken(
  token: string,
  projectId: string,
  certs: Certs,
): Promise<string | null> {
  try {
    const ticket = await client.verifySignedJwtWithCertsAsync(token, certs, projectId, [
      `https://securetoken.google.com/${projectId}`,
    ]);
    return ticket.getPayload()?.sub || null;
  } catch {
    return null;
  }
}

/** Rejects requests that don't carry a signed-in user's Firebase ID token. */
export function requireUser(projectId: string, loadCerts: () => Promise<Certs> = googleCerts) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1];
    if (!token) return res.status(401).json({ error: "Please sign in." });

    let certs: Certs;
    try {
      certs = await loadCerts();
    } catch (error) {
      console.error("Auth check unavailable:", error);
      return res.status(503).json({ error: "Sign-in check is unavailable. Try again shortly." });
    }

    const uid = await verifyFirebaseToken(token, projectId, certs);
    if (!uid) return res.status(401).json({ error: "Please sign in again." });
    res.locals.uid = uid;
    next();
  };
}

/** Per-user request limits, held in memory (each server instance counts separately). */
export function limitPerUser(perMinute: number, perDay: number) {
  const MINUTE = 60_000;
  const DAY = 24 * 60 * MINUTE;
  const usage = new Map<string, { minute: number; minuteStart: number; day: number; dayStart: number }>();

  return (_req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (usage.size > 5000) {
      for (const [key, u] of usage) if (now - u.dayStart >= DAY) usage.delete(key);
    }

    const uid: string = res.locals.uid;
    const u = usage.get(uid) || { minute: 0, minuteStart: now, day: 0, dayStart: now };
    if (now - u.minuteStart >= MINUTE) Object.assign(u, { minute: 0, minuteStart: now });
    if (now - u.dayStart >= DAY) Object.assign(u, { day: 0, dayStart: now });
    usage.set(uid, u);

    if (u.minute >= perMinute || u.day >= perDay) {
      return res.status(429).json({ error: "Too many requests. Please wait a moment." });
    }
    u.minute++;
    u.day++;
    next();
  };
}

import { createECDH, hkdfSync } from "node:crypto";
import { Router } from "express";
import webpush from "web-push";

// Notifications that reach a phone while Atheer is closed there. The page of the person who writes or asks for help
// sends the addresses of the family's phones, which only their own family can read. This server signs and encrypts
// the message for each phone and hands it to that phone's push service (Google, Apple, Mozilla or Microsoft).

const SITE = "https://pelle-dead-ohlin.github.io/Atheer-/"; // whom a push service can turn to
const MAX_PHONES = 100;
const HOUR = 60 * 60;

/** The only places browsers have their phones' addresses. This server must not send anything anywhere else. */
const PUSH_SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;

/**
 * The key pair that phones know this server by, worked out from a secret the server already has, so that nobody has to
 * set up another one. The secret can't be worked out from the keys. If it changes, phones get the new key the next time
 * Atheer is opened on them.
 */
export function pushKeys(secret: string) {
  const ecdh = createECDH("prime256v1");
  for (let n = 0; ; n++) {
    const privateKey = Buffer.from(hkdfSync("sha256", secret, "", `atheer web push ${n}`, 32));
    try {
      ecdh.setPrivateKey(privateKey);
    } catch {
      continue; // about one number in four billion is not a key
    }
    return { publicKey: ecdh.getPublicKey("base64url"), privateKey: privateKey.toString("base64url") };
  }
}

const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

function atPushService(endpoint: unknown): endpoint is string {
  try {
    const { protocol, hostname, port } = new URL(String(endpoint));
    return protocol === "https:" && port === "" && PUSH_SERVICES.test(hostname);
  } catch {
    return false;
  }
}

/** `/key` for pages that want to receive, `/send` for pages that have something to say. */
export function pushRoutes(secret: string | undefined, send: typeof webpush.sendNotification = webpush.sendNotification): Router {
  const router = Router();
  if (!secret) return router.use((_req, res) => { res.status(503).json({ error: "Notifications are not set up on this server" }); });
  const vapidDetails = { subject: SITE, ...pushKeys(secret) };

  router.post("/key", (_req, res) => { res.json({ key: vapidDetails.publicKey }); });

  router.post("/send", async (req, res) => {
    const { to, tag, urgent } = req.body || {};
    if (typeof tag !== "string" || !Array.isArray(to) || to.length === 0 || to.length > MAX_PHONES) {
      return res.status(400).json({ error: "The message is not valid" });
    }
    const reached = await Promise.all(to.map(async one => {
      const { endpoint, keys, title, body } = one || {};
      if (!atPushService(endpoint) || typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string") return false;
      if (typeof title !== "string" || typeof body !== "string") return false;
      try {
        await send({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } },
          JSON.stringify({ title: short(title, 120), body: short(body, 300), tag: tag.slice(0, 100), urgent: urgent === true }),
          { vapidDetails, urgency: "high", TTL: urgent ? HOUR : 24 * HOUR, timeout: 8000 });
        return true;
      } catch (error: any) {
        // 404 and 410: notifications were switched off on that phone, or Atheer was removed from it
        if (error?.statusCode !== 404 && error?.statusCode !== 410) console.error("Push Error:", error?.statusCode, error?.body || error);
        return false;
      }
    }));
    res.json({ reached });
  });
  return router;
}

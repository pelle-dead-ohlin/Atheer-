import { auth } from '../components/FirebaseProvider';

// Empty when the server also serves the page. GitHub Pages has no server, so that build sets it.
const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

const LONGEST_MS = 30_000;

async function send(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Not signed in');
  const res = await fetch(SERVER_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal,
  });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(error || `Request failed (${res.status})`), { status: res.status });
}

/** POST to our own server as the signed-in user. Throws on any non-2xx answer, with its `status`, and when there is none in time. */
export async function postAsUser<T>(path: string, body: unknown, longest = LONGEST_MS): Promise<T> {
  const res = await send(path, body, AbortSignal.timeout(longest));
  return await res.json().catch(() => ({})) as T;
}

/** The same for an answer that comes in pieces. Only its beginning has to be there in time. */
export async function streamAsUser(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(new Error('No answer in time')), LONGEST_MS);
  signal.addEventListener('abort', () => stop.abort(signal.reason), { once: true });
  try {
    return await send(path, body, stop.signal);
  } finally {
    clearTimeout(late);
  }
}

const AWAKE_MS = 4 * 60_000;
let woken = -AWAKE_MS;
/**
 * Our server sleeps when nobody has asked anything for a while, and takes seconds to start. This wakes it while
 * someone is still thinking of what to say. Browsers also ask once for each address whether they may use it.
 */
export function wakeServer() {
  if (performance.now() - woken < AWAKE_MS) return;
  woken = performance.now();
  for (const path of ['/api/gemini/agent', '/api/gemini/voice']) postAsUser(path, { wake: true }).catch(() => {}); // the question itself will tell
}

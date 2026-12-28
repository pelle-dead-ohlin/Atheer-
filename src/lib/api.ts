import { auth } from '../components/FirebaseProvider';

// Empty when the server also serves the page. GitHub Pages has no server, so that build sets it.
const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

const LONGEST_MS = 30_000;

/** POST to our own server as the signed-in user. Throws on any non-2xx answer, with its `status`, and when there is none in time. */
export async function postAsUser<T>(path: string, body: unknown, longest = LONGEST_MS): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Not signed in');
  const res = await fetch(SERVER_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(longest),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data as T;
}

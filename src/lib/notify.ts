// Sound, speech and system notifications while Atheer is open, in front or in the background.
// lib/push.ts is for when it is closed.

let audio: AudioContext | null = null;

/**
 * The one way out for all sound. iPhones and iPads only open it with a tap, and only this one: that is how Atheer can
 * speak first in a check-in, when nobody taps. Throws on a device without sound.
 */
export function speaker(): AudioContext {
  audio ??= new (window.AudioContext || (window as any).webkitAudioContext)() as AudioContext;
  return audio;
}

/**
 * Browsers only allow sound after a tap, so call this from a click or key press.
 * Resolves to true once sound can play.
 */
export async function unlockAudio(): Promise<boolean> {
  try {
    const out = speaker();
    if (out.state !== 'running') await out.resume();
    return out.state === 'running';
  } catch {
    return false;
  }
}

export function chime(urgent = false) {
  if (!audio || audio.state !== 'running') return;
  const notes = urgent ? [880, 660, 880, 660, 880, 660] : [660, 880];
  notes.forEach((frequency, i) => {
    const start = audio!.currentTime + i * 0.35;
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.4, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
    osc.connect(gain).connect(audio!.destination);
    osc.start(start);
    osc.stop(start + 0.33);
  });
}

/** With the device's own voice. Resolves when it has finished, or should have: browsers don't always say so. */
export async function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text.replace(/[\u2066-\u2069]/g, '')); // without the marks around names
  utterance.lang = /[\u0600-\u06FF]/.test(text) ? 'ar-SA' : 'en-US';
  utterance.rate = 0.9;
  await new Promise(done => {
    utterance.onend = utterance.onerror = done;
    setTimeout(done, 2000 + 100 * text.length);
    window.speechSynthesis.speak(utterance);
  });
}

export async function askForNotifications() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') await Notification.requestPermission();
  // Android only shows notifications through a service worker.
  await navigator.serviceWorker?.register(import.meta.env.BASE_URL + 'sw.js');
}

/** `silent`: only takes the place of one that was shown before, and does not stay until it is answered. Resolves to whether it is shown. */
export async function showNotification(title: string, body: string, tag: string, silent = false): Promise<boolean> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, { body, tag, silent, requireInteraction: !silent });
    else new Notification(title, { body, tag, silent });
    return true;
  } catch (err) {
    console.warn('Notification not shown:', err);
    return false;
  }
}

/** Takes notifications away that have been answered */
export async function clearNotifications(tag: string) {
  const registration = await navigator.serviceWorker?.getRegistration();
  (await registration?.getNotifications?.({ tag }))?.forEach(n => n.close()); // older iPhones can't
}

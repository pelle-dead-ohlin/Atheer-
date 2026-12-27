// Small choices kept on this device. Browsers can switch storage off, and then reading it throws:
// Atheer still has to work, it just forgets the choice when the page closes.

export function recall(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

/** An empty value forgets the choice. */
export function remember(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // storage is switched off
  }
}

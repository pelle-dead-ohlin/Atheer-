import { useSyncExternalStore } from 'react';
import { recall, remember } from './store';

export type Look = 'light' | 'dark';

const KEY = 'atheer_look'; // index.html reads it too, before the first paint
const page = document.documentElement;
const deviceIsDark = matchMedia('(prefers-color-scheme: dark)');
const switches = new Set<() => void>();
let chosen = recall(KEY) as Look | '';

function show() {
  page.dataset.look = chosen || (deviceIsDark.matches ? 'dark' : 'light');
  // The phone's own bar above the page takes the same colour
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(page).getPropertyValue('--ground').trim());
  switches.forEach(redraw => redraw());
}

// Here and not in the switch, so that it also works while no switch is on screen
deviceIsDark.addEventListener('change', show);
show();

function setLook(look: Look) {
  chosen = look;
  remember(KEY, look);
  show();
}

const watch = (redraw: () => void) => {
  switches.add(redraw);
  return () => { switches.delete(redraw); };
};

/** Light or dark. Follows the device until someone uses the switch; from then on their choice stays on this device. */
export function useLook() {
  return { look: useSyncExternalStore(watch, () => page.dataset.look as Look), setLook };
}

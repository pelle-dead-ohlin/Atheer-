import { useEffect, useState } from 'react';
import { askForNotifications, chime, unlockAudio } from '../lib/notify';
import { recall, remember } from '../lib/store';

const KEY = 'atheer_alerts_on';

/** Whether this browser may show notifications. `default`: it has not been answered yet. */
const allowed = (): NotificationPermission => ('Notification' in window ? Notification.permission : 'denied');

/** Current time, refreshed often enough for reminders to go off on time. */
export function useNow(everyMs = 15000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, everyMs);
    document.addEventListener('visibilitychange', tick); // catch up after sleep
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [everyMs]);
  return now;
}

/**
 * Sound and notifications for this device. With `keepAwake`, also stops the screen
 * sleeping once turned on, because a sleeping device can't sound a reminder.
 */
export function useDeviceAlerts(keepAwake: boolean) {
  const [enabled, setEnabled] = useState(() => recall(KEY) === '1');
  const [permission, setPermission] = useState(allowed);

  // Sound needs one tap after every page load, and phones can suspend it in the background
  const [soundOn, setSoundOn] = useState(false);
  useEffect(() => {
    const unlock = () => { unlockAudio().then(setSoundOn); };
    const onVisible = () => { if (document.visibilityState === 'visible') unlock(); };
    // Not pointerdown: touch screens don't count that as a tap
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !keepAwake || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) next.release();
        else lock = next;
      } catch (err) {
        console.warn('Screen may sleep:', err);
      }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release();
    };
  }, [enabled, keepAwake]);

  const enable = async () => {
    const sound = unlockAudio(); // has to start inside the tap
    remember(KEY, '1');
    setEnabled(true);
    try {
      await askForNotifications();
    } catch (err) {
      console.warn('Notifications unavailable:', err);
    }
    setPermission(allowed());
    setSoundOn(await sound);
    chime();
  };

  return { enabled, soundOn, permission, enable };
}

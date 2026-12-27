import { Phone } from 'lucide-react';

export type AlertProgress = 'sending' | 'sent' | 'failed';

interface EmergencyPanelProps {
  progress: AlertProgress;
  /** Left out while emergency calls are turned off */
  emergencyNumber?: string;
  onRetry: () => void;
  onClose: () => void;
}

/** Shown wherever help is asked for while calls are off, so nobody waits for an ambulance. */
export function NoCallNote() {
  return (
    <p className="text-center font-bold">
      Atheer does not call an ambulance.
      <span lang="ar" dir="rtl" className="block">أثير لا يتصل بالإسعاف</span>
    </p>
  );
}

const MESSAGE: Record<AlertProgress, string> = {
  sending: 'Alerting your family...',
  sent: 'Alert sent. Your family sees it when they have Atheer open, so phone them too if you need them now.',
  failed: 'Your family could NOT be alerted. Please phone them.',
};

/** Shown after asking for help: whether the family was alerted and, if calls are on, a button to phone for help. */
export default function EmergencyPanel({ progress, emergencyNumber, onRetry, onClose }: EmergencyPanelProps) {
  return (
    <div role="alertdialog" aria-label="Emergency" className="fixed inset-0 z-[120] bg-editorial-ink/70 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-white rounded-[40px] p-10 w-full max-w-md shadow-2xl text-center">
        {emergencyNumber && (
          <div className="mb-8">
            <a href={`tel:${emergencyNumber}`} className="w-full py-7 rounded-full bg-red-600 text-white flex items-center justify-center gap-3 text-2xl font-bold shadow-xl">
              <Phone className="w-7 h-7" />
              Call {emergencyNumber} / اتصل
            </a>
            <p className="mt-4 text-sm text-gray-500">If nothing opens, dial {emergencyNumber} on any phone.</p>
          </div>
        )}
        <p role="status" className={`text-lg ${progress === 'failed' ? 'text-red-700 font-bold' : ''}`}>{MESSAGE[progress]}</p>
        {!emergencyNumber && <div className="mt-6"><NoCallNote /></div>}
        {progress === 'failed' && (
          <button onClick={onRetry} className="mt-4 w-full py-4 rounded-full bg-editorial-ink text-white font-bold">Try the alert again</button>
        )}
        <button onClick={onClose} className="mt-6 py-3 px-6 underline text-gray-600">Close / إغلاق</button>
      </div>
    </div>
  );
}

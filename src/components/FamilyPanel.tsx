import { ReactNode, useEffect, useState } from 'react';
import { ChevronRight, LogOut } from 'lucide-react';
import { DEFAULT_EMERGENCY_NUMBER, EMERGENCY_CALLS, replaceFamilyCode, updateFamily } from '../lib/actions';
import { Person } from '../lib/care';
import { useLanguage } from '../lib/language';
import { Reach } from '../lib/push';
import { ago } from '../lib/when';
import { line } from '../lib/words';
import { Family } from '../types';
import { useAsk } from './Ask';
import { column, Panel } from './Frame';
import { PrivacyLink } from './Privacy';
import { box, Button, Card, Dialog, field, Initial, Said, TextButton } from './ui';

/** The way in, on the home screen */
export function FamilyRow({ people, title, small, onClick }: { people: Person[]; title: string; small: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${box} flex w-full flex-wrap items-center gap-x-3.5 gap-y-2 px-4.5 py-3.5 text-start`}>
      <span className="flex shrink-0">
        {people.slice(0, 3).map((p, i) => <Initial key={p.uid} name={p.name} className={`${small ? 'size-10 t-18' : 'size-11.5 t-20'} ${i === 0 ? '' : small ? '-ms-2' : '-ms-2.5'}`} />)}
      </span>
      <span className="min-w-min flex-1 t-18 snug font-semibold">{title}</span>
      <ChevronRight aria-hidden className="size-[22px] shrink-0 rtl:-scale-x-100" />
    </button>
  );
}

const Words = ({ title, children }: { title: string; children: ReactNode }) => (
  <div><h2 className="t-19 snug font-semibold">{title}</h2><p className="mt-0.5 t-16 text-soft">{children}</p></div>
);

function FamilyCode({ familyId, code }: { familyId: string; code: string }) {
  const { w } = useLanguage();
  const { ask, save } = useAsk();
  const [shown, show] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 4000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => navigator.clipboard.writeText(code).then(() => setCopied(true), () => show(true)); // not allowed: then it can be read
  const replace = async () => {
    if (!await ask(w.newCodeAsk, w.newCodeYes)) return;
    setBusy(true);
    await save(() => replaceFamilyCode(familyId, code), w.fail.code);
    setBusy(false);
  };
  return (
    <Card className="px-4.5 pt-4 pb-2">
      <Words title={w.code}>{w.codeText}</Words>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 rounded-[18px] border border-line bg-well py-1.5 ps-4.5 pe-4">
        <span className={shown ? 't-20 font-semibold tracking-[.12em]' : 't-17 font-medium'}>{shown ? <bdi dir="ltr">{code}</bdi> : w.hidden}</span>
        <span className="flex gap-4">
          <TextButton onClick={() => show(!shown)}>{shown ? w.hide : w.show}</TextButton>
          <TextButton onClick={copy}><span aria-live="polite">{copied ? w.copied : w.copy}</span></TextButton>
        </span>
      </div>
      <TextButton className="mt-1.5 t-17" disabled={busy} onClick={replace}>{w.newCode}</TextButton>
    </Card>
  );
}

/** Which number the emergency button calls. Only while calls are on. */
function EmergencyNumber({ familyId, number }: { familyId: string; number: string }) {
  const { w } = useLanguage();
  const { save } = useAsk();
  const [next, setNext] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const submit = async () => {
    const clean = (next || '').replace(/[\s()-]/g, '');
    if (!/^\+?[0-9]{2,15}$/.test(clean)) return setWrong(true);
    if (await save(() => updateFamily(familyId, { emergencyNumber: clean }), w.fail.number)) setNext(null);
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Words title={w.emergencyNumber}><bdi dir="ltr">{number}</bdi></Words>
        <Button tone="quiet" size="small" onClick={() => { setWrong(false); setNext(number); }}>{w.change}</Button>
      </div>
      {next !== null && (
        <Dialog title={w.numberAsk} onClose={() => setNext(null)}>
          <form className="mt-4 flex flex-col gap-4" onSubmit={e => { e.preventDefault(); submit(); }}>
            <input data-first type="tel" dir="ltr" aria-label={w.emergencyNumber} value={next} onChange={e => setNext(e.target.value)} className={field} />
            {wrong && <p role="alert" className="font-semibold text-alert">{w.numberWrong}</p>}
            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" className="grow">{w.change}</Button>
              <Button tone="quiet" className="grow" onClick={() => setNext(null)}>{w.cancel}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  );
}

/** Who is in the family, its code, this device's alerts, and signing out. */
export default function FamilyPanel({ title, familyId, family, people, sharing, now, sound, urgent, onSignOut, onClose }: {
  title: string;
  familyId: string;
  family: Family | null;
  people: Person[];
  /** Whether this device shares its own place */
  sharing: boolean;
  now: Date;
  /** Left out for the elderly person, whose reminders have their own switch */
  sound?: { on: boolean; reach: Reach; turnOn: () => void };
  urgent?: string;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const { w, lang } = useLanguage();
  const place = (p: Person) => (p.you ? sharing : p.live) ? w.person.locationOn : p.at && !p.you ? w.person.seen(ago(p.at.updatedAt, now, lang)) : w.person.locationOff;
  return (
    <Panel title={title} urgent={urgent} onClose={onClose}>
      <div className={`${column} flex flex-col gap-4.5 pt-5 pb-7`}>
        <Card className="px-4.5 py-1.5">
          {family?.name && <p className="pt-3 pb-1 t-17 text-soft"><Said>{family.name}</Said></p>}
          <ul>
            {people.map(p => (
              <li key={p.uid} className="flex items-center gap-3.5 border-t border-rule py-3 first:border-t-0">
                <Initial name={p.name} className="size-12.5 t-22" />
                <div className="min-w-0">
                  <p className="t-19 leading-[1.35] font-semibold"><Said>{p.name}</Said></p>
                  <p className="t-16 text-soft">{line(w, p.you ? w.person.you : p.elderly ? w.person.elderly : w.person.family, place(p))}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        {sound && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-[1_1_10.6rem]"><Words title={w.sound}>{sound.on ? w.reach[sound.reach] : w.soundText}</Words></div>
              {!sound.on && <Button tone="quiet" size="small" onClick={sound.turnOn}>{w.turnOn}</Button>}
            </div>
          </Card>
        )}
        {family?.code && <FamilyCode familyId={familyId} code={family.code} />}
        {EMERGENCY_CALLS && family && <EmergencyNumber familyId={familyId} number={family.emergencyNumber || DEFAULT_EMERGENCY_NUMBER} />}
        <PrivacyLink className="justify-start! self-start px-1.5 text-start" />
        <button type="button" onClick={onSignOut} className="flex min-h-12 items-center gap-2.5 self-start px-1.5 t-18 font-semibold">
          <LogOut aria-hidden className="size-[22px] rtl:-scale-x-100" />{w.signOut}
        </button>
      </div>
    </Panel>
  );
}

import { FormEvent, useState } from 'react';
import { User } from 'firebase/auth';
import { Check } from 'lucide-react';
import { createFamily, joinFamily } from '../lib/actions';
import { useLanguage } from '../lib/language';
import { UserRole } from '../types';
import { useFirebase } from './FirebaseProvider';
import { column, PlainHeader } from './Frame';
import { accountName } from './SignIn';
import { Button, Card, field, TextButton } from './ui';

/** One of two large choices, with a line about what it means */
function Choice({ name, title, text, chosen, onChoose }: { name: string; title: string; text?: string; chosen: boolean; onChoose: () => void }) {
  return (
    <label className={`flex items-center gap-3.5 rounded-[22px] border-2 px-4.5 py-4 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${chosen ? 'border-olive bg-well' : 'border-edge'}`}>
      <input type="radio" name={name} checked={chosen} onChange={onChoose} required className="sr-only" />
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${chosen ? 'border-olive bg-olive text-on-olive' : 'border-edge'}`}>{chosen && <Check className="size-4.5" strokeWidth={3} />}</span>
      <span><span className="block t-19 snug font-semibold">{title}</span>{text && <> <span className="block t-17 snug text-soft">{text}</span></>}</span>
    </label>
  );
}

/** The first visit: who you are, then which family. */
export default function Onboarding({ user }: { user: User }) {
  const { signOut, adoptProfile } = useFirebase();
  const { w } = useLanguage();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>();
  const [action, setAction] = useState<'start' | 'join'>();
  const [familyName, setFamilyName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'codeNotFound' | 'failed' | ''>('');
  const account = accountName(user.email);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) return setStep(2);
    setBusy(true);
    setError('');
    const me = { uid: user.uid, displayName: name.trim(), role: role! };
    try {
      adoptProfile(action === 'start' ? await createFamily(me, familyName.trim()) : await joinFamily(me, code));
    } catch (err: any) {
      console.error('Setup failed:', err);
      setError(err.code === 'atheer/code-not-found' ? 'codeNotFound' : 'failed');
      setBusy(false);
    }
  };

  const label = 'mb-2 block t-17 font-semibold';
  return (
    <div className="flex min-h-dvh flex-col">
      <PlainHeader />
      <main className={`${column} flex-1 pt-3 pb-12`}>
        <h1 className="serif-34 text-balance">{step === 1 ? w.setup.welcome : w.setup.yourFamily}</h1>
        <p className="mt-1 mb-5 t-18 text-soft">{step === 1 ? w.setup.first : w.setup.choose}</p>
        <Card className="p-5 sm:p-7">
          <form key={step} onSubmit={submit} className="flex flex-col gap-5">
            {step === 1 ? (
              <>
                <label>
                  <span className={label}>{w.setup.name}</span>
                  <input required dir="auto" pattern=".*\S.*" autoComplete="name" maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder={w.setup.nameExample} className={field} />
                </label>
                <fieldset>
                  <legend className={label}>{w.setup.who}</legend>
                  <div className="flex flex-col gap-3">
                    <Choice name="role" title={w.setup.family} text={w.setup.familyText} chosen={role === UserRole.FAMILY_MEMBER} onChoose={() => setRole(UserRole.FAMILY_MEMBER)} />
                    <Choice name="role" title={w.setup.elderly} text={w.setup.elderlyText} chosen={role === UserRole.ELDERLY} onChoose={() => setRole(UserRole.ELDERLY)} />
                  </div>
                </fieldset>
                <Button type="submit" disabled={!name.trim() || !role} className="w-full">{w.setup.next}</Button>
              </>
            ) : (
              <>
                <fieldset>
                  <legend className="sr-only">{w.setup.yourFamily}</legend>
                  <div className="flex flex-col gap-3">
                    <Choice name="action" title={w.setup.start} chosen={action === 'start'} onChoose={() => { setAction('start'); setError(''); }} />
                    <Choice name="action" title={w.setup.join} chosen={action === 'join'} onChoose={() => { setAction('join'); setError(''); }} />
                  </div>
                </fieldset>
                {action === 'start' && (
                  <label>
                    <span className={label}>{w.setup.familyName}</span>
                    <input required dir="auto" pattern=".*\S.*" maxLength={100} value={familyName} onChange={e => setFamilyName(e.target.value)} placeholder={w.setup.familyNameExample} className={field} />
                  </label>
                )}
                {action === 'join' && (
                  <label>
                    <span className={label}>{w.code}</span>
                    <input
                      required dir="ltr" minLength={6} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                      value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))} className={`${field} t-24 font-semibold tracking-[.18em]`}
                    />
                    <span className="mt-1.5 block t-16 snug text-soft">{w.setup.codeText}</span>
                  </label>
                )}
                {error && <p role="alert" className="snug font-semibold text-alert">{w.setup[error]}</p>}
                <div className="flex flex-wrap gap-2.5">
                  <Button type="submit" className="grow" disabled={busy || !action}>{busy ? w.setup.working : action === 'join' ? w.setup.joinButton : w.setup.startButton}</Button>
                  <Button tone="quiet" className="grow" disabled={busy} onClick={() => { setStep(1); setError(''); }}>{w.back}</Button>
                </div>
              </>
            )}
          </form>
        </Card>
        <p className="mt-5 flex flex-wrap items-center gap-x-2.5 text-soft">
          {account ? w.setup.signedInAs(account) : w.setup.signedIn}
          <TextButton onClick={signOut}>{w.setup.another}</TextButton>
        </p>
      </main>
    </div>
  );
}

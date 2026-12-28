import { FormEvent, useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { useLanguage } from '../lib/language';
import { startSample } from '../lib/trySample';
import { Words } from '../lib/words';
import { auth, useFirebase } from './FirebaseProvider';
import { column, Emblem, PlainHeader } from './Frame';
import { PrivacyLink } from './Privacy';
import { Button, Card, field, TextButton } from './ui';

const ERRORS: Record<string, keyof Words['signInError']> = {
  'auth/invalid-credential': 'wrong',
  'auth/wrong-password': 'wrong',
  'auth/user-not-found': 'wrong',
  'auth/email-already-in-use': 'taken',
  'auth/invalid-email': 'login',
  'auth/too-many-requests': 'tooMany',
  'auth/network-request-failed': 'offline',
  'auth/popup-blocked': 'popup',
  'auth/weak-password': 'weak',
  'auth/password-does-not-meet-requirements': 'weak',
};

// Firebase needs an email, so a username becomes an address that can never receive mail
const USERNAME_DOMAIN = '@username.invalid';
const toEmail = (login: string) => (login.includes('@') ? login : login.toLowerCase() + USERNAME_DOMAIN);
export const accountName = (email: string | null) => email?.replace(USERNAME_DOMAIN, '');

// Closing the Google window is a choice, not an error
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export default function SignIn() {
  const { signInWithGoogle } = useFirebase();
  const { w, setLang } = useLanguage();
  const [isNew, setIsNew] = useState(false);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof Words['signInError'] | 'emailFirst' | ''>('');
  const [resetSent, setResetSent] = useState(false);

  const quiet = () => { setError(''); setResetSent(false); };
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    quiet();
    try {
      await action();
    } catch (err: any) {
      if (CANCELLED.includes(err.code)) return;
      console.error('Sign-in failed:', err);
      setError(ERRORS[err.code] || 'other');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => (isNew ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, toEmail(login.trim()), password));
  };
  const resetPassword = () => {
    quiet();
    if (!login.includes('@')) return setError('emailFirst');
    run(async () => {
      // The answer says "if this email has an account", so an unknown one is not an error
      await sendPasswordResetEmail(auth, login.trim()).catch(err => { if (err.code !== 'auth/user-not-found') throw err; });
      setResetSent(true);
    });
  };

  const [trying, setTrying] = useState<'' | 'busy' | 'failed'>('');
  const trySample = async () => {
    setTrying('busy');
    try {
      await startSample();
      setLang('en'); // which is what everything in it was written in
    } catch (err) {
      console.error('Could not set up the sample family:', err);
      setTrying('failed');
    }
  };

  const label = 'mb-2 block t-17 font-semibold';
  return (
    <div className="flex min-h-dvh flex-col">
      <PlainHeader />
      <main className={`${column} flex max-w-120! flex-1 flex-col justify-center pt-4 pb-12`}>
        <div className="mb-7 text-center">
          <Emblem className="mx-auto size-[72px]" />
          <h1 className="mt-4 serif-44">{w.app}</h1>
          <p className="mt-1 t-18 text-balance text-soft">{w.signIn.tagline}</p>
        </div>
        <Card className="p-5 sm:p-7">
          <Button tone="strong" className="w-full" disabled={busy} onClick={() => run(signInWithGoogle)}>{w.signIn.google}</Button>
          <p className="my-4.5 text-center text-soft">{w.signIn.or}</p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <label>
              <span className={label}>{w.signIn.login}</span>
              <input required dir="auto" autoComplete="username" autoCapitalize="none" spellCheck={false} value={login} onChange={e => setLogin(e.target.value)} className={field} />
            </label>
            <label>
              <span className={label}>{w.signIn.password}</span>
              <input
                type="password" required dir="auto" minLength={isNew ? 8 : undefined} autoComplete={isNew ? 'new-password' : 'current-password'}
                value={password} onChange={e => setPassword(e.target.value)} className={field}
              />
              {isNew && <span className="mt-1.5 block t-16 snug text-soft">{w.signIn.hint}</span>}
            </label>
            {error && <p role="alert" className="snug font-semibold text-alert">{error === 'emailFirst' ? w.signIn.emailFirst : w.signInError[error]}</p>}
            {resetSent && <p role="status" className="snug font-semibold">{w.signIn.resetSent}</p>}
            <Button type="submit" disabled={busy} className="w-full">{isNew ? w.signIn.create : w.signIn.submit}</Button>
          </form>
          <div className="mt-3 flex flex-wrap justify-center gap-x-6">
            <TextButton disabled={busy} onClick={() => { setIsNew(!isNew); quiet(); }}>{isNew ? w.signIn.haveAccount : w.signIn.newAccount}</TextButton>
            {!isNew && <TextButton disabled={busy} onClick={resetPassword}>{w.signIn.forgot}</TextButton>}
          </div>
        </Card>
        <Card className="mt-5 px-5 pt-4.5 pb-5 sm:px-7">
          <h2 className="serif-24">{w.sample.looking}</h2>
          <p className="mt-1 mb-4 t-17 snug">{w.sample.lookingText}</p>
          <Button tone="quiet" className="w-full" disabled={busy || trying === 'busy'} onClick={trySample}>{trying === 'busy' ? w.sample.starting : w.sample.start}</Button>
          <p role="status" className="snug font-semibold text-alert empty:hidden not-empty:mt-3">{trying === 'failed' ? w.sample.failed : ''}</p>
        </Card>
        <PrivacyLink className="mt-4 self-center" />
      </main>
    </div>
  );
}

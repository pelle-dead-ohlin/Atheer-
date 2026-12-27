import { FormEvent, useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, useFirebase } from './FirebaseProvider';

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'That login or password is not right.',
  'auth/wrong-password': 'That login or password is not right.',
  'auth/user-not-found': 'That login or password is not right.',
  'auth/email-already-in-use': 'That email or username is taken. Sign in instead, or use Google if you joined with it.',
  'auth/invalid-email': 'Use a full email address, or a username with only letters, numbers, dots and dashes.',
  'auth/too-many-requests': 'Too many tries. Please wait a few minutes.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
};

// Firebase needs an email, so a username becomes an address that can never receive mail
const USERNAME_DOMAIN = '@username.invalid';
const toEmail = (login: string) => (login.includes('@') ? login : login.toLowerCase() + USERNAME_DOMAIN);
export const accountName = (email: string | null) => email?.replace(USERNAME_DOMAIN, '');

// Closing the Google window is a choice, not an error
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export default function SignIn() {
  const { signInWithGoogle } = useFirebase();
  const [isNew, setIsNew] = useState(false);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err: any) {
      if (CANCELLED.includes(err.code)) return;
      console.error('Sign-in failed:', err);
      // Firebase explains which password rule was missed
      const weak = ['auth/weak-password', 'auth/password-does-not-meet-requirements'].includes(err.code);
      setError(weak ? 'Please choose a longer password.' : ERRORS[err.code] || 'Could not sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => (isNew ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, toEmail(login.trim()), password));
  };

  const resetPassword = () => {
    if (!login.includes('@')) {
      setNotice('');
      setError('Enter your email first, then tap "Forgot password?" again. An account with only a username has no email to send a reset link to.');
      return;
    }
    run(async () => {
      await sendPasswordResetEmail(auth, login.trim());
      setNotice('If this email has a password account, a reset link is on its way.');
    });
  };

  const field = 'w-full p-4 bg-editorial-bg border-none rounded-2xl focus:ring-2 focus:ring-editorial-accent text-lg';
  const link = 'font-bold text-editorial-accent hover:underline disabled:opacity-50';

  return (
    <>
      <button
        onClick={() => run(signInWithGoogle)}
        disabled={busy}
        className="w-full py-5 bg-editorial-ink text-white rounded-full font-bold text-lg hover:bg-black transition-all shadow-2xl active:scale-95 disabled:opacity-50"
      >
        Continue with Google
      </button>
      <p className="my-5 text-sm text-gray-500">or use an email or username</p>
      <form onSubmit={submit} className="space-y-3 text-left">
        <label className="block">
          <span className="block mb-1 text-sm font-bold">Email or username</span>
          <input required autoComplete="username" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="block mb-1 text-sm font-bold">Password</span>
          <input
            type="password"
            required
            minLength={isNew ? 8 : undefined}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
          {isNew && <span className="block mt-1 text-sm text-gray-500">At least 8 characters. Without an email, a forgotten password can't be reset.</span>}
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
        <button
          disabled={busy}
          className="w-full py-4 bg-editorial-accent text-white rounded-full font-bold text-lg hover:bg-editorial-ink transition disabled:opacity-50"
        >
          {isNew ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <div className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
        <button onClick={() => { setIsNew(!isNew); setError(''); setNotice(''); }} disabled={busy} className={link}>
          {isNew ? 'I have an account' : 'Create an account'}
        </button>
        {!isNew && <button onClick={resetPassword} disabled={busy} className={link}>Forgot password?</button>}
      </div>
    </>
  );
}

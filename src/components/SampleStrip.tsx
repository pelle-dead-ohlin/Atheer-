import { useState } from 'react';
import { ExternalLink, LogOut } from 'lucide-react';
import { useLanguage } from '../lib/language';
import { SAMPLE_NAMES } from '../lib/sample';
import { become, openBeside } from '../lib/trySample';
import { UserProfile } from '../types';
import { useAsk } from './Ask';
import { Button, Dialog, TextButton } from './ui';

/** At the top while someone is trying the sample family: who they are now, the other screen, and what there is to try. */
export default function SampleStrip({ profile, onLeave }: { profile: UserProfile; onLeave: () => void }) {
  const { w } = useLanguage();
  const { save } = useAsk();
  const [open, setOpen] = useState(false);
  const other = profile.displayName === SAMPLE_NAMES.fatima ? 'sara' : 'fatima', name = SAMPLE_NAMES[other];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full flex-wrap items-center justify-center gap-x-3 bg-strong px-5 py-2 text-center t-16 leading-tight font-medium text-on-strong">
        <span>{w.sample.you(profile.displayName)}</span>
        <span className="font-semibold underline underline-offset-4">{w.sample.more}</span>
      </button>
      {open && (
        <Dialog title={w.sample.title} onClose={() => setOpen(false)}>
          <div className="mt-3 flex flex-col gap-4.5">
            <p className="snug">{w.sample.about}</p>
            <div className="flex flex-col gap-2.5">
              <Button data-first onClick={() => save(() => become(other), w.sample.failed)}>{w.sample.become(name)}</Button>
              <Button tone="quiet" icon={ExternalLink} onClick={() => { openBeside(other); setOpen(false); }}>{w.sample.beside(name)}</Button>
            </div>
            <div>
              <h3 className="t-18 font-semibold">{w.sample.tryThis}</h3>
              <ul className="mt-1.5 flex list-disc flex-col gap-1.5 ps-5.5 t-17 snug">{w.sample.ideas.map(one => <li key={one}>{one}</li>)}</ul>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-rule pt-1.5">
              <TextButton onClick={() => setOpen(false)}>{w.close}</TextButton>
              <button type="button" onClick={onLeave} className="inline-flex min-h-[46px] items-center gap-2 t-17 font-semibold"><LogOut aria-hidden className="size-5 rtl:-scale-x-100" />{w.sample.leave}</button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

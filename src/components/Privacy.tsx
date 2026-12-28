import { useState } from 'react';
import { Eye } from 'lucide-react';
import { useLanguage } from '../lib/language';
import { column, Panel } from './Frame';
import { Card, TextButton } from './ui';

const TERMS = 'https://ai.google.dev/gemini-api/terms';

/**
 * What Atheer can see, and who sees it. If one of these changes, the words in lib/words.ts have to change with it:
 * what the AI gets (lib/looks.ts, server/agent.ts, server/week.ts) and who may read what (firestore.rules).
 */
function PrivacyPanel({ onClose }: { onClose: () => void }) {
  const { w } = useLanguage();
  const row = (who: string, what: string) => (
    <div className="flex flex-wrap gap-x-3"><dt className="min-w-26 font-semibold">{who}</dt><dd className="min-w-min flex-[1_1_11rem]">{what}</dd></div>
  );
  return (
    <Panel title={w.privacy.title} onClose={onClose}>
      <div className={`${column} flex flex-col gap-5 pt-5 pb-8`}>
        <p className="t-18">{w.privacy.intro}</p>
        <Card className="px-4.5 py-1">
          {w.privacy.items.map(({ what, family, ai }) => (
            <section key={what} className="border-t border-rule py-3.5 first:border-t-0">
              <h2 className="mb-1.5 t-19 snug font-semibold">{what}</h2>
              <dl className="flex flex-col gap-1 t-17 snug">{row(w.privacy.family, family)}{row(w.privacy.ai, ai)}</dl>
            </section>
          ))}
        </Card>
        <section>
          <h2 className="serif-24">{w.privacy.moreTitle}</h2>
          <ul className="mt-2 flex list-disc flex-col gap-2 ps-5.5 t-17 snug">{w.privacy.more.map(one => <li key={one}>{one}</li>)}</ul>
          <a href={TERMS} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-[46px] items-center t-17 snug font-semibold text-mark underline underline-offset-4">{w.privacy.terms}</a>
        </section>
      </div>
    </Panel>
  );
}

/** The way there, wherever someone may wonder */
export function PrivacyLink({ className = '' }: { className?: string }) {
  const { w } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TextButton className={`gap-2 t-17 ${className}`} onClick={() => setOpen(true)}><Eye aria-hidden className="size-[1.2em] shrink-0" />{w.privacy.link}</TextButton>
      {open && <PrivacyPanel onClose={() => setOpen(false)} />}
    </>
  );
}

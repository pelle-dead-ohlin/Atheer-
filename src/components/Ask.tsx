import { createContext, ReactNode, useContext, useState } from 'react';
import { useLanguage } from '../lib/language';
import { Button, Dialog } from './ui';

interface Asking {
  question: string;
  /** What the button says. Without it, there is only something to read. */
  yes?: string;
  answer: (yes: boolean) => void;
}

interface Ask {
  /** A question with a button to agree and one to cancel */
  ask: (question: string, yes: string) => Promise<boolean>;
  tell: (message: string) => void;
  /** Runs a save, and says so if it didn't work */
  save: (action: () => Promise<unknown>, failure: string) => Promise<boolean>;
}

const AskContext = createContext<Ask | undefined>(undefined);

export function AskProvider({ children }: { children: ReactNode }) {
  const { w } = useLanguage();
  const [asking, setAsking] = useState<Asking | null>(null);

  const open = (question: string, yes?: string) =>
    new Promise<boolean>(resolve => setAsking({ question, yes, answer: result => { setAsking(null); resolve(result); } }));

  const tell = (message: string) => { open(message); };
  const save = async (action: () => Promise<unknown>, failure: string) => {
    try {
      await action();
      return true;
    } catch (err) {
      console.error(failure, err);
      tell(`${failure} ${w.again}`);
      return false;
    }
  };

  return (
    <AskContext.Provider value={{ ask: open, tell, save }}>
      {children}
      {asking && (
        <Dialog role="alertdialog" title={asking.question} onClose={() => asking.answer(false)}>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {asking.yes && <Button tone="strong" className="grow" onClick={() => asking.answer(true)}>{asking.yes}</Button>}
            <Button tone={asking.yes ? 'quiet' : 'olive'} data-first className="grow" onClick={() => asking.answer(false)}>
              {asking.yes ? w.cancel : w.ok}
            </Button>
          </div>
        </Dialog>
      )}
    </AskContext.Provider>
  );
}

export function useAsk() {
  const ask = useContext(AskContext);
  if (!ask) throw new Error('useAsk must be used within AskProvider');
  return ask;
}

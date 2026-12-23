// Taking the career out of this browser, bringing one in, and starting over.
import { useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { readProfile, resetProfile, writeProfile } from './profile';
import type { Profile } from './profile';
import { MAX_FILE_BYTES, exportCareer, importCareer } from './transfer';
import type { RecapModule } from './useRecap';

interface CareerDataProps {
  profile: Profile;
  recap: RecapModule | null;
  onChange(profile: Profile): void;
}

type Pending = { kind: 'reset' } | { kind: 'import'; profile: Profile; dropped: number } | null;

const matches = (n: number): string => `${n} ${n === 1 ? 'match' : 'matches'}`;

export const CareerData: React.FC<CareerDataProps> = ({ profile, recap, onChange }) => {
  const [pending, setPending] = useState<Pending>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const say = (text: string, bad = false): void => setMessage({ text, bad });

  const save = (): void => {
    try {
      const url = URL.createObjectURL(new Blob([exportCareer(readProfile())], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'arctic-dominion-career.json';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      say('Career file saved to your downloads.');
    } catch {
      say('This browser would not save the file.', true);
    }
  };

  const open = async (chosen: File | undefined): Promise<void> => {
    if (!chosen || !recap) return;
    setPending(null);
    if (chosen.size > MAX_FILE_BYTES) {
      say('That file is too large to be a career file.', true);
      return;
    }
    let text: string;
    try {
      text = await chosen.text();
    } catch {
      say('That file could not be opened.', true);
      return;
    }
    const result = importCareer(text, recap.isRecord);
    if (!result.ok) {
      say(result.message, true);
      return;
    }
    setMessage(null);
    setPending({ kind: 'import', profile: result.profile, dropped: result.dropped });
  };

  const confirm = (): void => {
    if (pending?.kind === 'import') {
      const stored = writeProfile(pending.profile);
      say(stored ? 'Career imported.' : 'Career imported for this visit. This browser would not store it.', !stored);
    } else if (pending?.kind === 'reset') {
      resetProfile();
      say('Career reset.');
    }
    setPending(null);
    onChange(readProfile());
  };

  return (
    <section className="career-data" aria-labelledby="career-data-title">
      <h3 id="career-data-title">Your career file</h3>
      <p className="career-note">Kept in this browser only. Export it to keep a copy or to move it to another device.</p>
      <div className="career-row">
        <button type="button" className="career-btn" onClick={save}><Icon name="save" size={16} />Export</button>
        <button type="button" className="career-btn" disabled={!recap} onClick={() => file.current?.click()}>
          <Icon name="files" size={16} />Import
        </button>
        <button type="button" className="career-btn career-btn--danger" onClick={() => { setMessage(null); setPending({ kind: 'reset' }); }}>
          <Icon name="warning" size={16} />Reset
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={event => {
            void open(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      {pending && (
        <div className="career-confirm" role="alertdialog" aria-label="Please confirm">
          <p>
            {pending.kind === 'reset'
              ? `Delete your whole career: ${matches(profile.played)}, every achievement and unlock? This cannot be undone.`
              : `Replace your career (${matches(profile.played)}) with the one in the file (${matches(pending.profile.played)})?`}
            {pending.kind === 'import' && pending.dropped > 0
              && ` ${pending.dropped} damaged ${pending.dropped === 1 ? 'replay is' : 'replays are'} left out.`}
          </p>
          <div className="career-row">
            <button type="button" className="career-btn career-btn--danger" onClick={confirm}>
              {pending.kind === 'reset' ? 'Delete my career' : 'Replace it'}
            </button>
            <button type="button" className="career-btn" autoFocus onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
      <p className={`career-message${message?.bad ? ' is-bad' : ''}`} role="status">{message?.text}</p>
    </section>
  );
};

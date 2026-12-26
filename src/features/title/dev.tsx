// Development page for the title, the new-game step and the opening scene. Not part of the build.
//   ?saved=1        with a match to continue      ?first=1  a first visit
//   ?intro=russia   the scene alone               ?length=short
//   ?help=1         How to play, with the button of the walkthrough
//   ?calm=1         reduced motion
import { StrictMode, Suspense, lazy, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import '../../App.css';
import { menuMusic } from '../../app/music';
import type { FactionId } from '../../types/game';
import { introLength } from '../intro/introLength';
import { updateSettings } from '../settings/settingsStore';
import { Dialog } from '../../app/Dialog';
import { Tutorial } from '../../components/Tutorial';
import { TitleScreen } from './index';

const Intro = lazy(() => import('../intro').then(m => ({ default: m.Intro })));

const query = new URLSearchParams(location.search);
const calls: string[] = [];
Object.assign(window, { calls });
if (query.has('calm')) updateSettings({ reducedMotion: query.get('calm') === '1' });
document.documentElement.classList.toggle('calm', query.get('calm') === '1');

const Dev: React.FC = () => {
  const [film, setFilm] = useState<{ faction: FactionId; length: 'full' | 'short' } | null>(
    query.has('intro')
      ? { faction: query.get('intro') as FactionId, length: query.get('length') === 'short' ? 'short' : 'full' }
      : null,
  );
  const say = (text: string): void => {
    calls.push(text);
  };

  if (query.has('help')) {
    return (
      <Dialog label="How to play" width={640} onClose={() => say('closed')}>
        <Tutorial onComplete={() => say('complete')} onPractice={() => say('practice')} />
      </Dialog>
    );
  }
  if (film) {
    return (
      <Suspense fallback={null}>
        <Intro {...film} onDone={() => { say('done'); setFilm(null); }} />
      </Suspense>
    );
  }
  return (
    <TitleScreen
      saved={query.has('saved') ? { faction: 'russia', turn: 8, date: 'Winter 2033' } : null}
      firstVisit={query.has('first')}
      offerGuide={query.has('first')}
      onContinue={async () => {
        say('continue');
        return query.get('saved') === 'bad' ? 'This save is damaged and cannot be opened.' : null;
      }}
      onStart={match => {
        say(`start ${JSON.stringify(match)}`);
        const length = introLength();
        if (length) setFilm({ faction: match.faction, length });
      }}
      onOpenPanel={panel => say(`panel ${panel}`)}
    />
  );
};

menuMusic();
createRoot(document.getElementById('root')!).render(<StrictMode><Dev /></StrictMode>);

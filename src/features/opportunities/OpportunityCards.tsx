// The place of the offers in the Actions section. There are none on the first turn, so the cards come with the first order.
import { Suspense, lazy, useState } from 'react';
import { openOffers } from '../../game/opportunities';
import type { PanelProps } from '../../game/session';
import { activePlans } from '../../game/threats';

const importDesk = () => import('./OfferDesk');
const OfferDesk = lazy(() => importDesk().then(m => ({ default: m.OfferDesk })));

/** Fetches the cards before the first offer, ultimatum or countermove can arrive. */
export const preloadUltimatum = (): void => {
  // Only a head start: if this fails, the real request reports the problem.
  importDesk().catch(() => undefined);
};

export const OpportunityCards: React.FC<PanelProps & { onShowZone?: (zoneId: string) => void }> = props => {
  const { game } = props.session;
  // Once there was an offer it stays, because the last one leaves a result behind.
  const [used, setUsed] = useState(false);
  if (!used && (openOffers(game).length > 0 || activePlans(game).length > 0)) setUsed(true);
  return used ? <Suspense fallback={null}><OfferDesk {...props} /></Suspense> : null;
};

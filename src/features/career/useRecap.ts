import { useEffect, useState } from 'react';

export type RecapModule = typeof import('../recap');

/** The replay, the share picture and the record check, fetched when the page opens. */
export const useRecap = (): { recap: RecapModule | null; failed: boolean } => {
  const [recap, setRecap] = useState<RecapModule | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let here = true;
    import('../recap').then(
      module => { if (here) setRecap(module); },
      () => { if (here) setFailed(true); },
    );
    return () => { here = false; };
  }, []);
  return { recap, failed };
};

/** Unfolds one offer, once the place it stands in is open. The walk there is fetched with the first press: without it the place is open all the same. */
export const openOffer = (offerId: string): void => {
  import('./leadTo').then(({ leadToOffer }) => leadToOffer(offerId)).catch(() => undefined);
};

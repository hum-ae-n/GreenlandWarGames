/** What a rival does if nobody answers, as a sentence of its own. */
export const threatText = (threat: string): string => `${threat.charAt(0).toUpperCase()}${threat.slice(1)}${/[.!?]$/.test(threat) ? '' : '.'}`;

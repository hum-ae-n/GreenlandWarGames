import { useSyncExternalStore } from 'react';

// The place beside End turn where messages appear. The bar at the bottom draws the slot, and ToastStack fills it, wherever it is mounted.

let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();

const setSlot = (element: HTMLElement | null): void => {
  slot = element;
  listeners.forEach(fn => fn());
};

const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useMessageSlot = (): HTMLElement | null => useSyncExternalStore(subscribe, () => slot);

export const MessageSlot: React.FC = () => <div ref={setSlot} className="message-slot" />;
